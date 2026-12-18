import { Router, type NextFunction, type Response } from 'express';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { makeServerId, signTokenQr, verifyTokenQr } from '../../src/db/crypto.ts';
import { db } from '../../src/db/index.ts';
import {
  canteens,
  categories,
  idCards,
  menuItems,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  pickupSlots,
  profiles,
  stalls,
  stockTransactions,
  tokenCounters,
  walletLedger,
  wallets,
  wastageRecords,
} from '../../src/db/schema.ts';
import {
  hasPermission,
  requireAuth,
  requirePermission,
  requireRole,
  type AuthRequest,
} from '../../src/middleware/auth.ts';
import type { OrderStatus } from '../../src/types/domain.ts';
import { AppError, getOperatingDate, moneyStr, toMoney } from '../errors.ts';
import { broadcastEvent } from '../realtime.ts';
import {
  createNotification,
  hydrateOrders,
  loadSettings,
  loadSingleOrder,
  writeAudit,
} from '../serializers.ts';

const router = Router();
const ACTIVE_STATUSES = ['received', 'accepted', 'preparing', 'ready', 'pending_payment'] as const;

interface RawOrderLine {
  foodItemId: string;
  quantity: number;
  notes?: string;
}

function parseOrderLines(raw: unknown): RawOrderLine[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new AppError('INVALID_INPUT', 'Select at least one menu item to place an order.', 400);
  }
  if (raw.length > 30) {
    throw new AppError('INVALID_INPUT', 'Too many line items in a single order.', 400);
  }
  const lines: RawOrderLine[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') {
      throw new AppError('INVALID_INPUT', 'Invalid item entry in order payload.', 400);
    }
    const obj = entry as Record<string, unknown>;
    const foodItemId = String(obj.foodItemId ?? '').trim();
    const quantity = Number(obj.quantity);
    const notes = typeof obj.notes === 'string' ? obj.notes.trim().slice(0, 160) : undefined;
    if (!foodItemId) {
      throw new AppError('INVALID_INPUT', 'Each order item must specify a menu item ID.', 400);
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      throw new AppError('INVALID_INPUT', 'Item quantity must be a whole number between 1 and 20.', 400);
    }
    lines.push({ foodItemId, quantity, notes: notes || undefined });
  }
  return lines;
}

async function allocateDailyToken(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  canteenId: string,
  settingsLimit: number,
): Promise<{ token: string; tokenDate: string; sequence: number; qrSignature: string }> {
  const tokenDate = getOperatingDate();
  const canteenRows = await tx
    .select({ dailyTokenLimit: canteens.dailyTokenLimit, code: canteens.code })
    .from(canteens)
    .where(eq(canteens.id, canteenId))
    .limit(1);
  const code = canteenRows[0]?.code || 'NC';
  const configuredCap = Math.min(999, settingsLimit || canteenRows[0]?.dailyTokenLimit || 900);

  const counterRows = await tx
    .insert(tokenCounters)
    .values({
      canteenId,
      tokenDate,
      lastNumber: 1,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [tokenCounters.canteenId, tokenCounters.tokenDate],
      set: {
        lastNumber: sql`${tokenCounters.lastNumber} + 1`,
        updatedAt: new Date(),
      },
    })
    .returning({ lastNumber: tokenCounters.lastNumber });

  const sequence = counterRows[0]?.lastNumber ?? 1;
  if (sequence > configuredCap) {
    throw new AppError(
      'TOKEN_LIMIT_REACHED',
      `Today's token limit (${configuredCap}) has been reached.`,
      409,
    );
  }
  const token = `${code}-${String(sequence).padStart(3, '0')}`;
  const qrSignature = signTokenQr(canteenId, tokenDate, token);
  return { token, tokenDate, sequence, qrSignature };
}

/** GET /api/v1/orders — Role-scoped orders list */
router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const rows =
      actor.role === 'student'
        ? await db
            .select()
            .from(orders)
            .where(eq(orders.studentId, actor.id))
            .orderBy(desc(orders.createdAt))
            .limit(100)
        : await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(200);
    const hydrated = await hydrateOrders(rows);
    res.json({ orders: hydrated });
  } catch (err) {
    next(err);
  }
});

/** GET /api/v1/orders/:id — Single order (owner, staff, or admin) */
router.get('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const order = await loadSingleOrder(String(req.params.id));
    if (!order) {
      throw new AppError('ORDER_NOT_FOUND', 'Order not found.', 404);
    }
    if (actor.role === 'student' && order.studentId !== actor.id) {
      throw new AppError('UNAUTHORIZED', 'You cannot view another student’s order.', 403);
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/orders — Atomic student checkout (BR-03, BR-13, BR-22, FR-H04..H05, FR-H10) */
router.post('/', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const headerKey = req.header('Idempotency-Key')?.trim();
    const bodyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
    const idempotencyKey = (headerKey || bodyKey || makeServerId('idem')).slice(0, 120);

    const paymentMethod = String(body.paymentMethod ?? '');
    if (paymentMethod !== 'wallet' && paymentMethod !== 'upi_demo' && paymentMethod !== 'cash_counter') {
      throw new AppError('INVALID_INPUT', 'Unsupported payment method.', 400);
    }
    const pickupSlotId = typeof body.pickupSlotId === 'string' ? body.pickupSlotId.trim() : '';
    const lines = parseOrderLines(body.items);

    // Fast-path idempotency check
    const existingRows = await db
      .select()
      .from(orders)
      .where(eq(orders.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existingRows[0]) {
      if (existingRows[0].studentId !== actor.id) {
        throw new AppError('DUPLICATE_ORDER', 'This idempotency key belongs to another order.', 409);
      }
      const hydrated = await hydrateOrders(existingRows);
      res.json({ order: hydrated[0], idempotent: true });
      return;
    }

    const qtyByItem = new Map<string, number>();
    let totalPortions = 0;
    for (const line of lines) {
      qtyByItem.set(line.foodItemId, (qtyByItem.get(line.foodItemId) ?? 0) + line.quantity);
      totalPortions += line.quantity;
    }
    const sortedItemIds = Array.from(qtyByItem.keys()).sort();
    const canteenId = actor.canteenId || 'canteen-1';

    const txResult = await db.transaction(async (tx) => {
      const settings = await loadSettings(tx);
      if (settings.isCanteenClosed) {
        throw new AppError(
          'ITEM_UNAVAILABLE',
          settings.closureNotice || 'The canteen is temporarily closed for new orders.',
          409,
        );
      }

      if (paymentMethod === 'upi_demo' && !settings.demoMode) {
        throw new AppError(
          'DEMO_MODE_REQUIRED',
          'Simulated UPI checkout is only available while Track B demo mode is enabled.',
          403,
        );
      }

      // BR-03: Max 3 active orders per student
      const activeCountRows = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(orders)
        .where(
          and(
            eq(orders.studentId, actor.id),
            inArray(orders.status, [...ACTIVE_STATUSES]),
          ),
        );
      if ((activeCountRows[0]?.count ?? 0) >= 3) {
        throw new AppError(
          'INVALID_INPUT',
          'You already have 3 active orders. Collect or cancel one before placing another.',
          409,
        );
      }

      // Lock menu items in deterministic sorted ID order
      const lockedItems = await tx
        .select()
        .from(menuItems)
        .where(inArray(menuItems.id, sortedItemIds))
        .orderBy(asc(menuItems.id))
        .for('update');
      const itemMap = new Map(lockedItems.map((m) => [m.id, m]));

      for (const id of sortedItemIds) {
        const item = itemMap.get(id);
        const needed = qtyByItem.get(id) ?? 0;
        if (!item || item.isArchived || !item.manualAvailable) {
          throw new AppError(
            'ITEM_UNAVAILABLE',
            item ? `${item.name} is currently unavailable.` : 'One or more menu items no longer exist.',
            409,
          );
        }
        if (item.stockCount < needed) {
          throw new AppError(
            'INSUFFICIENT_STOCK',
            `Only ${item.stockCount} portion(s) of ${item.name} remaining.`,
            409,
            { foodItemId: item.id, available: item.stockCount },
          );
        }
      }

      // Verify involved stalls are active
      const stallIds = Array.from(new Set(lockedItems.map((m) => m.stallId)));
      const stallRows = await tx.select().from(stalls).where(inArray(stalls.id, stallIds));
      for (const s of stallRows) {
        if (!s.isActive) {
          throw new AppError('ITEM_UNAVAILABLE', `${s.name} is currently closed.`, 409);
        }
      }

      // Category check for lunch check-in requirement
      const catIds = Array.from(new Set(lockedItems.map((m) => m.categoryId)));
      const catRows = await tx.select().from(categories).where(inArray(categories.id, catIds));
      const catLunchSet = new Set(catRows.filter((c) => c.requiresLunchCheckIn).map((c) => c.id));
      const needsLunchCheckIn = lockedItems.some(
        (m) => m.requiresLunchCheckIn || catLunchSet.has(m.categoryId),
      );

      // Load student's ID card (for lunch tap-in and frozen-card check)
      const cardRows = await tx
        .select()
        .from(idCards)
        .where(eq(idCards.studentId, actor.id))
        .limit(1);
      const card = cardRows[0];

      if (needsLunchCheckIn) {
        const windowMs = (settings.lunchCheckInWindowHours || 3) * 60 * 60 * 1000;
        const checkedInAt = card?.lastCheckInAt ? card.lastCheckInAt.getTime() : 0;
        if (!checkedInAt || Date.now() - checkedInAt > windowMs) {
          throw new AppError(
            'CHECKIN_REQUIRED',
            `Lunch items require an ID card tap-in within the last ${settings.lunchCheckInWindowHours} hours.`,
            403,
          );
        }
      }

      // Pickup slot capacity lock
      let resolvedSlotId: string | null = null;
      let resolvedPickupLabel: string | null = null;
      if (pickupSlotId) {
        const slotRows = await tx
          .select()
          .from(pickupSlots)
          .where(eq(pickupSlots.id, pickupSlotId))
          .for('update');
        const slot = slotRows[0];
        if (!slot || !slot.isActive) {
          throw new AppError('SLOT_UNAVAILABLE', 'Selected pickup slot is unavailable.', 409);
        }
        if (slot.portionsBooked + totalPortions > slot.maxPortions) {
          throw new AppError(
            'SLOT_UNAVAILABLE',
            `Pickup slot ${slot.label} does not have enough capacity left.`,
            409,
          );
        }
        await tx
          .update(pickupSlots)
          .set({ portionsBooked: slot.portionsBooked + totalPortions })
          .where(eq(pickupSlots.id, slot.id));
        resolvedSlotId = slot.id;
        resolvedPickupLabel = slot.label;
      }

      // BR-13: Calculate totals strictly from server-side DB prices
      let subtotal = 0;
      for (const line of lines) {
        const item = itemMap.get(line.foodItemId)!;
        subtotal += toMoney(item.price) * line.quantity;
      }
      subtotal = toMoney(subtotal);
      const taxAmount = toMoney(subtotal * ((settings.taxRatePercent || 0) / 100));
      const total = toMoney(subtotal + taxAmount);

      const orderId = makeServerId('ord');
      const { token, tokenDate, qrSignature } = await allocateDailyToken(
        tx,
        canteenId,
        settings.dailyTokenLimit,
      );

      let paymentStatus: 'pending' | 'paid' = 'pending';
      let paymentRef = `CASH-${token}`;
      let paymentNote: string | null = null;
      let isSimulated = false;

      if (paymentMethod === 'wallet') {
        if (card?.isFrozen) {
          throw new AppError(
            'CARD_FROZEN',
            'Your campus ID card is frozen. Unfreeze it or choose counter payment.',
            403,
          );
        }
        const walletRows = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.studentId, actor.id))
          .for('update');
        const wallet = walletRows[0];
        const currentBalance = wallet ? toMoney(wallet.balance) : 0;
        if (!wallet || currentBalance < total) {
          throw new AppError(
            'INSUFFICIENT_WALLET_BALANCE',
            `Insufficient wallet balance. Available ₹${currentBalance.toFixed(2)}, required ₹${total.toFixed(2)}.`,
            409,
          );
        }
        const nextBalance = toMoney(currentBalance - total);
        await tx
          .update(wallets)
          .set({
            balance: moneyStr(nextBalance),
            version: wallet.version + 1,
            updatedAt: new Date(),
          })
          .where(eq(wallets.studentId, actor.id));

        await tx.insert(walletLedger).values({
          id: makeServerId('wt'),
          studentId: actor.id,
          type: 'payment',
          amount: moneyStr(-total),
          balanceAfter: moneyStr(nextBalance),
          reference: token,
          reason: `Order ${token} payment`,
          idempotencyKey: `order_pay_${orderId}`,
          actorId: actor.id,
        });
        paymentStatus = 'paid';
        paymentRef = `WAL-${token}`;
        isSimulated = true;
        paymentNote = 'Track B demo wallet payment';
      } else if (paymentMethod === 'upi_demo') {
        paymentStatus = 'paid';
        paymentRef = `UPI-DEMO-${token}`;
        isSimulated = true;
        paymentNote = 'Track B demo UPI payment — no real transfer';
      }

      const primaryStallId = itemMap.get(lines[0].foodItemId)!.stallId;
      const now = new Date();

      await tx.insert(orders).values({
        id: orderId,
        token,
        tokenDate,
        canteenId,
        stallId: primaryStallId,
        studentId: actor.id,
        studentName: actor.name,
        pickupSlotId: resolvedSlotId,
        pickupLabel: resolvedPickupLabel,
        status: 'received',
        paymentMethod,
        paymentStatus,
        subtotal: moneyStr(subtotal),
        taxAmount: moneyStr(taxAmount),
        total: moneyStr(total),
        prepStarted: false,
        readyAt: null,
        expiryProcessed: false,
        idempotencyKey,
        qrSignature,
        onBehalf: false,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      for (const line of lines) {
        const item = itemMap.get(line.foodItemId)!;
        await tx.insert(orderItems).values({
          id: makeServerId('oi'),
          orderId,
          foodItemId: item.id,
          nameSnapshot: item.name,
          quantity: line.quantity,
          unitPrice: moneyStr(toMoney(item.price)),
          isRestockEligible: item.isRestockEligible,
          notes: line.notes ?? null,
        });
      }

      // Deduct stock & emit low-stock notifications
      for (const id of sortedItemIds) {
        const item = itemMap.get(id)!;
        const needed = qtyByItem.get(id) ?? 0;
        const nextStock = Math.max(0, item.stockCount - needed);
        await tx
          .update(menuItems)
          .set({
            stockCount: nextStock,
            version: item.version + 1,
            updatedAt: now,
          })
          .where(eq(menuItems.id, item.id));

        await tx.insert(stockTransactions).values({
          id: makeServerId('sm'),
          targetType: 'menu_item',
          targetId: item.id,
          targetName: item.name,
          type: 'order_deduction',
          delta: -needed,
          unit: 'portions',
          reason: `Order ${token}`,
          actorLabel: actor.name,
          orderId,
          createdAt: now,
        });

        if (nextStock <= settings.lowStockThreshold && item.stockCount > settings.lowStockThreshold) {
          await createNotification(tx, {
            targetRole: 'staff',
            type: 'stock',
            title: nextStock === 0 ? `${item.name} sold out` : `${item.name} running low`,
            message: `${nextStock} portion(s) remaining after order ${token}.`,
          });
        }
      }

      await tx.insert(orderStatusHistory).values({
        id: makeServerId('osh'),
        orderId,
        status: 'received',
        actorLabel: actor.name,
        note: resolvedPickupLabel ? `Pickup slot: ${resolvedPickupLabel}` : 'Order placed',
        changedAt: now,
      });

      await tx.insert(payments).values({
        id: makeServerId('pay'),
        orderId,
        tokenSnapshot: token,
        studentName: actor.name,
        method: paymentMethod,
        amount: moneyStr(total),
        status: paymentStatus,
        reference: paymentRef,
        isSimulated,
        note: paymentNote,
        createdAt: now,
      });

      await createNotification(tx, {
        targetRole: 'student',
        userId: actor.id,
        type: 'order',
        title: `Order ${token} confirmed`,
        message: `Total ₹${total.toFixed(2)}. Track live status from your Orders page.`,
      });

      await createNotification(tx, {
        targetRole: 'staff',
        type: 'order',
        title: `New order ${token}`,
        message: `${actor.name} ordered ${totalPortions} item(s) · ₹${total.toFixed(2)}.`,
      });

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'ORDER_CREATED',
        entity: 'order',
        entityId: orderId,
        details: { token, total, paymentMethod, paymentStatus, portions: totalPortions },
      });

      return { orderId, token, paymentMethod };
    });

    const order = await loadSingleOrder(txResult.orderId);
    broadcastEvent(
      'order:created',
      { roles: ['staff', 'admin'], userIds: [actor.id] },
      { orderId: txResult.orderId, token: txResult.token, status: 'received' },
    );
    broadcastEvent('menu:updated', { public: true });
    if (txResult.paymentMethod === 'wallet') {
      broadcastEvent('wallet:updated', { userIds: [actor.id] });
    }
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/orders/walk-in — Staff walk-in / help-desk order (exempt from lunch tap-in) */
router.post(
  '/walk-in',
  requireAuth,
  requirePermission('ORDER_ON_BEHALF'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const customerName = String(body.customerName ?? '').trim().slice(0, 80);
      const studentId = typeof body.studentId === 'string' && body.studentId.trim() ? body.studentId.trim() : null;
      const paymentMethod = String(body.paymentMethod ?? 'cash_counter');
      const pickupSlotId = typeof body.pickupSlotId === 'string' ? body.pickupSlotId.trim() : '';
      const idempotencyKey = (
        req.header('Idempotency-Key')?.trim() ||
        (typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '') ||
        makeServerId('walkin')
      ).slice(0, 120);

      if (!customerName) {
        throw new AppError('INVALID_INPUT', 'Enter the customer name for the walk-in order.', 400);
      }
      if (paymentMethod !== 'cash_counter' && paymentMethod !== 'card_counter' && paymentMethod !== 'wallet') {
        throw new AppError('INVALID_INPUT', 'Unsupported walk-in payment method.', 400);
      }
      if (paymentMethod === 'wallet' && !studentId) {
        throw new AppError('INVALID_INPUT', 'Select a student account to charge a campus wallet.', 400);
      }
      const lines = parseOrderLines(body.items);

      const qtyByItem = new Map<string, number>();
      let totalPortions = 0;
      for (const line of lines) {
        qtyByItem.set(line.foodItemId, (qtyByItem.get(line.foodItemId) ?? 0) + line.quantity);
        totalPortions += line.quantity;
      }
      const sortedItemIds = Array.from(qtyByItem.keys()).sort();
      const canteenId = actor.canteenId || 'canteen-1';

      const txResult = await db.transaction(async (tx) => {
        const settings = await loadSettings(tx);
        const lockedItems = await tx
          .select()
          .from(menuItems)
          .where(inArray(menuItems.id, sortedItemIds))
          .orderBy(asc(menuItems.id))
          .for('update');
        const itemMap = new Map(lockedItems.map((m) => [m.id, m]));

        for (const id of sortedItemIds) {
          const item = itemMap.get(id);
          const needed = qtyByItem.get(id) ?? 0;
          if (!item || item.isArchived || !item.manualAvailable) {
            throw new AppError('ITEM_UNAVAILABLE', item ? `${item.name} is unavailable.` : 'Item not found.', 409);
          }
          if (item.stockCount < needed) {
            throw new AppError('INSUFFICIENT_STOCK', `Only ${item.stockCount} of ${item.name} remaining.`, 409);
          }
        }

        let resolvedSlotId: string | null = null;
        let resolvedPickupLabel: string | null = null;
        if (pickupSlotId) {
          const slotRows = await tx
            .select()
            .from(pickupSlots)
            .where(eq(pickupSlots.id, pickupSlotId))
            .for('update');
          const slot = slotRows[0];
          if (slot && slot.isActive && slot.portionsBooked + totalPortions <= slot.maxPortions) {
            await tx
              .update(pickupSlots)
              .set({ portionsBooked: slot.portionsBooked + totalPortions })
              .where(eq(pickupSlots.id, slot.id));
            resolvedSlotId = slot.id;
            resolvedPickupLabel = slot.label;
          }
        }

        let subtotal = 0;
        for (const line of lines) {
          subtotal += toMoney(itemMap.get(line.foodItemId)!.price) * line.quantity;
        }
        subtotal = toMoney(subtotal);
        const taxAmount = toMoney(subtotal * ((settings.taxRatePercent || 0) / 100));
        const total = toMoney(subtotal + taxAmount);

        const orderId = makeServerId('ord');
        const { token, tokenDate, qrSignature } = await allocateDailyToken(
          tx,
          canteenId,
          settings.dailyTokenLimit,
        );

        let paymentStatus: 'pending' | 'paid' = 'paid';
        let paymentRef = `WALKIN-${token}`;
        let isSimulated = false;

        if (paymentMethod === 'wallet' && studentId) {
          const studentRows = await tx.select().from(profiles).where(eq(profiles.id, studentId)).limit(1);
          if (!studentRows[0]) {
            throw new AppError('INVALID_INPUT', 'Selected student account was not found.', 404);
          }
          const cardRows = await tx.select().from(idCards).where(eq(idCards.studentId, studentId)).limit(1);
          if (cardRows[0]?.isFrozen) {
            throw new AppError('CARD_FROZEN', 'Student’s campus ID card is frozen.', 403);
          }
          const walletRows = await tx
            .select()
            .from(wallets)
            .where(eq(wallets.studentId, studentId))
            .for('update');
          const wallet = walletRows[0];
          const bal = wallet ? toMoney(wallet.balance) : 0;
          if (!wallet || bal < total) {
            throw new AppError('INSUFFICIENT_WALLET_BALANCE', 'Student wallet balance is insufficient.', 409);
          }
          const nextBal = toMoney(bal - total);
          await tx
            .update(wallets)
            .set({ balance: moneyStr(nextBal), version: wallet.version + 1, updatedAt: new Date() })
            .where(eq(wallets.studentId, studentId));
          await tx.insert(walletLedger).values({
            id: makeServerId('wt'),
            studentId,
            type: 'payment',
            amount: moneyStr(-total),
            balanceAfter: moneyStr(nextBal),
            reference: token,
            reason: `Walk-in order ${token} by ${actor.name}`,
            idempotencyKey: `order_pay_${orderId}`,
            actorId: actor.id,
          });
          paymentRef = `WAL-${token}`;
          isSimulated = true;
        } else {
          paymentStatus = 'paid';
          paymentRef = paymentMethod === 'card_counter' ? `CARD-${token}` : `CASH-${token}`;
        }

        const primaryStallId = itemMap.get(lines[0].foodItemId)!.stallId;
        const now = new Date();

        await tx.insert(orders).values({
          id: orderId,
          token,
          tokenDate,
          canteenId,
          stallId: primaryStallId,
          studentId,
          studentName: customerName,
          pickupSlotId: resolvedSlotId,
          pickupLabel: resolvedPickupLabel,
          status: 'accepted',
          paymentMethod,
          paymentStatus,
          subtotal: moneyStr(subtotal),
          taxAmount: moneyStr(taxAmount),
          total: moneyStr(total),
          prepStarted: false,
          readyAt: null,
          expiryProcessed: false,
          idempotencyKey,
          qrSignature,
          onBehalf: true,
          version: 1,
          createdAt: now,
          updatedAt: now,
        });

        for (const line of lines) {
          const item = itemMap.get(line.foodItemId)!;
          await tx.insert(orderItems).values({
            id: makeServerId('oi'),
            orderId,
            foodItemId: item.id,
            nameSnapshot: item.name,
            quantity: line.quantity,
            unitPrice: moneyStr(toMoney(item.price)),
            isRestockEligible: item.isRestockEligible,
            notes: line.notes ?? null,
          });
        }

        for (const id of sortedItemIds) {
          const item = itemMap.get(id)!;
          const needed = qtyByItem.get(id) ?? 0;
          await tx
            .update(menuItems)
            .set({ stockCount: Math.max(0, item.stockCount - needed), version: item.version + 1, updatedAt: now })
            .where(eq(menuItems.id, item.id));
          await tx.insert(stockTransactions).values({
            id: makeServerId('sm'),
            targetType: 'menu_item',
            targetId: item.id,
            targetName: item.name,
            type: 'order_deduction',
            delta: -needed,
            unit: 'portions',
            reason: `Walk-in order ${token}`,
            actorLabel: actor.name,
            orderId,
            createdAt: now,
          });
        }

        await tx.insert(orderStatusHistory).values([
          {
            id: makeServerId('osh'),
            orderId,
            status: 'received',
            actorLabel: actor.name,
            note: 'Walk-in counter order',
            changedAt: now,
          },
          {
            id: makeServerId('osh'),
            orderId,
            status: 'accepted',
            actorLabel: actor.name,
            note: 'Auto-accepted at counter',
            changedAt: now,
          },
        ]);

        await tx.insert(payments).values({
          id: makeServerId('pay'),
          orderId,
          tokenSnapshot: token,
          studentName: customerName,
          method: paymentMethod,
          amount: moneyStr(total),
          status: paymentStatus,
          reference: paymentRef,
          recordedBy: actor.name,
          isSimulated,
          note: 'Recorded at walk-in counter',
          createdAt: now,
        });

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'WALKIN_ORDER_CREATED',
          entity: 'order',
          entityId: orderId,
          details: { token, total, paymentMethod, customerName },
        });

        return { orderId, token, studentId };
      });

      const order = await loadSingleOrder(txResult.orderId);
      broadcastEvent(
        'order:created',
        { roles: ['staff', 'admin'], userIds: txResult.studentId ? [txResult.studentId] : [] },
        { orderId: txResult.orderId, token: txResult.token, status: 'accepted' },
      );
      broadcastEvent('menu:updated', { public: true });
      if (txResult.studentId && paymentMethod === 'wallet') {
        broadcastEvent('wallet:updated', { userIds: [txResult.studentId] });
      }
      res.status(201).json({ order });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/orders/:id/status — Staff status transition with FR-H11 packaged snack shortcut */
router.patch(
  '/:id/status',
  requireAuth,
  requirePermission('ORDER_STATUS'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const orderId = String(req.params.id);
      const nextStatus = String((req.body as Record<string, unknown>)?.status ?? '') as OrderStatus;

      const updatedMeta = await db.transaction(async (tx) => {
        const rows = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
        const current = rows[0];
        if (!current) {
          throw new AppError('ORDER_NOT_FOUND', 'Order not found.', 404);
        }
        const from = current.status as OrderStatus;
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
        const allRestockEligible = items.length > 0 && items.every((i) => i.isRestockEligible);

        let allowed = false;
        let prepStarted = current.prepStarted;
        let readyAt = current.readyAt;
        let note: string | null = null;
        const now = new Date();

        if (from === 'received' && nextStatus === 'accepted') {
          allowed = true;
        } else if (from === 'accepted' && nextStatus === 'preparing') {
          allowed = true;
          prepStarted = true;
        } else if (from === 'accepted' && nextStatus === 'ready') {
          if (allRestockEligible && hasPermission(actor, 'MENU_EDIT')) {
            // FR-H11 / BR-25: Packaged snack shortcut keeps prepStarted = false
            allowed = true;
            prepStarted = false;
            readyAt = now;
            note = 'Packaged snack ready without kitchen prep (FR-H11)';
          } else {
            throw new AppError(
              'INVALID_STATUS_TRANSITION',
              'Only packaged restock-eligible snack orders can jump directly from Accepted to Ready by staff with MENU_EDIT.',
              409,
            );
          }
        } else if (from === 'preparing' && nextStatus === 'ready') {
          allowed = true;
          prepStarted = true;
          readyAt = now;
        } else if (from === 'ready' && nextStatus === 'collected') {
          allowed = true;
        }

        if (!allowed) {
          throw new AppError(
            'INVALID_STATUS_TRANSITION',
            `Cannot move order from ${from} to ${nextStatus}.`,
            409,
          );
        }

        await tx
          .update(orders)
          .set({
            status: nextStatus,
            prepStarted,
            readyAt,
            version: current.version + 1,
            updatedAt: now,
          })
          .where(eq(orders.id, orderId));

        await tx.insert(orderStatusHistory).values({
          id: makeServerId('osh'),
          orderId,
          status: nextStatus,
          actorLabel: actor.name,
          note,
          changedAt: now,
        });

        if (current.studentId && (nextStatus === 'accepted' || nextStatus === 'ready' || nextStatus === 'collected')) {
          await createNotification(tx, {
            targetRole: 'student',
            userId: current.studentId,
            type: nextStatus === 'ready' ? 'pickup' : 'order',
            title:
              nextStatus === 'ready'
                ? `Token ${current.token} is ready!`
                : `Token ${current.token} — ${nextStatus}`,
            message:
              nextStatus === 'ready'
                ? 'Please collect your order at the counter before the grace period ends.'
                : `Updated by ${actor.name}.`,
          });
        }

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'ORDER_STATUS_CHANGED',
          entity: 'order',
          entityId: orderId,
          details: { token: current.token, from, to: nextStatus, prepStarted },
        });

        return { studentId: current.studentId, token: current.token };
      });

      const order = await loadSingleOrder(orderId);
      broadcastEvent(
        'order:updated',
        { roles: ['staff', 'admin'], userIds: updatedMeta.studentId ? [updatedMeta.studentId] : [] },
        { orderId, token: updatedMeta.token, status: nextStatus },
      );
      res.json({ order });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/orders/:id/cancel — Student (received/accepted) or staff (ORDER_CANCEL + reason) */
router.post('/:id/cancel', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const orderId = String(req.params.id);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reasonCode = String(body.reasonCode ?? 'student_request').trim().slice(0, 60);
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';

    const meta = await db.transaction(async (tx) => {
      const rows = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
      const current = rows[0];
      if (!current) {
        throw new AppError('ORDER_NOT_FOUND', 'Order not found.', 404);
      }

      if (actor.role === 'student') {
        if (current.studentId !== actor.id) {
          throw new AppError('UNAUTHORIZED', 'You can only cancel your own orders.', 403);
        }
        if (current.status !== 'received' && current.status !== 'accepted') {
          throw new AppError(
            'INVALID_STATUS_TRANSITION',
            'Orders can only be cancelled before preparation starts (BR-04).',
            409,
          );
        }
      } else {
        if (!hasPermission(actor, 'ORDER_CANCEL')) {
          throw new AppError('UNAUTHORIZED', 'Missing ORDER_CANCEL permission.', 403);
        }
        if (!reasonCode) {
          throw new AppError('INVALID_INPUT', 'A cancellation reason code is required.', 400);
        }
        if (
          current.status === 'collected' ||
          current.status === 'cancelled' ||
          current.status === 'missed_pickup'
        ) {
          throw new AppError('INVALID_STATUS_TRANSITION', `Order is already ${current.status}.`, 409);
        }
      }

      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
      const now = new Date();
      let refunded = false;

      // Release pickup slot capacity
      if (current.pickupSlotId) {
        const totalPortions = items.reduce((s, i) => s + i.quantity, 0);
        const slotRows = await tx
          .select()
          .from(pickupSlots)
          .where(eq(pickupSlots.id, current.pickupSlotId))
          .for('update');
        if (slotRows[0]) {
          await tx
            .update(pickupSlots)
            .set({ portionsBooked: Math.max(0, slotRows[0].portionsBooked - totalPortions) })
            .where(eq(pickupSlots.id, slotRows[0].id));
        }
      }

      // Refund paid wallet atomically
      if (current.paymentMethod === 'wallet' && current.paymentStatus === 'paid' && current.studentId) {
        const refundAmount = toMoney(current.total);
        const walletRows = await tx
          .select()
          .from(wallets)
          .where(eq(wallets.studentId, current.studentId))
          .for('update');
        if (walletRows[0]) {
          const nextBal = toMoney(toMoney(walletRows[0].balance) + refundAmount);
          await tx
            .update(wallets)
            .set({ balance: moneyStr(nextBal), version: walletRows[0].version + 1, updatedAt: now })
            .where(eq(wallets.studentId, current.studentId));
          await tx
            .insert(walletLedger)
            .values({
              id: makeServerId('wt'),
              studentId: current.studentId,
              type: 'refund',
              amount: moneyStr(refundAmount),
              balanceAfter: moneyStr(nextBal),
              reference: current.token,
              reason: `Full refund for cancelled order ${current.token}`,
              idempotencyKey: `cancel_refund_${orderId}`,
              actorId: actor.id,
              createdAt: now,
            })
            .onConflictDoNothing();
          refunded = true;
        }
      } else if (current.paymentMethod === 'upi_demo' && current.paymentStatus === 'paid') {
        refunded = true;
      }

      // Restore stock if prep hasn't started; otherwise record wastage
      const today = getOperatingDate();
      for (const item of items) {
        if (!current.prepStarted) {
          const mRows = await tx
            .select()
            .from(menuItems)
            .where(eq(menuItems.id, item.foodItemId))
            .for('update');
          if (mRows[0]) {
            await tx
              .update(menuItems)
              .set({ stockCount: mRows[0].stockCount + item.quantity, updatedAt: now })
              .where(eq(menuItems.id, mRows[0].id));
          }
          await tx.insert(stockTransactions).values({
            id: makeServerId('sm'),
            targetType: 'menu_item',
            targetId: item.foodItemId,
            targetName: item.nameSnapshot,
            type: 'restock',
            delta: item.quantity,
            unit: 'portions',
            reason: `Cancelled before prep (${current.token})`,
            actorLabel: actor.name,
            orderId,
            createdAt: now,
          });
        } else {
          await tx.insert(wastageRecords).values({
            id: makeServerId('wst'),
            date: today,
            foodItemId: item.foodItemId,
            foodItemName: item.nameSnapshot,
            portions: item.quantity,
            estimatedCost: moneyStr(toMoney(item.unitPrice) * item.quantity),
            reason: `Cancelled after prep started (${current.token})`,
            actorId: actor.id,
            actorLabel: actor.name,
            createdAt: now,
          });
        }
      }

      await tx
        .update(orders)
        .set({
          status: 'cancelled',
          paymentStatus: refunded ? 'refunded' : current.paymentStatus === 'pending' ? 'failed' : current.paymentStatus,
          cancelReasonCode: reasonCode,
          cancelNote: note || null,
          version: current.version + 1,
          updatedAt: now,
        })
        .where(eq(orders.id, orderId));

      await tx
        .update(payments)
        .set({
          status: refunded ? 'refunded' : current.paymentStatus === 'pending' ? 'failed' : current.paymentStatus,
          note: refunded ? `Refunded on cancellation (${reasonCode})` : `Cancelled (${reasonCode})`,
        })
        .where(eq(payments.orderId, orderId));

      await tx.insert(orderStatusHistory).values({
        id: makeServerId('osh'),
        orderId,
        status: 'cancelled',
        actorLabel: actor.name,
        note: note || reasonCode,
        changedAt: now,
      });

      if (current.studentId) {
        await createNotification(tx, {
          targetRole: 'student',
          userId: current.studentId,
          type: 'order',
          title: `Order ${current.token} cancelled`,
          message: refunded
            ? `₹${toMoney(current.total).toFixed(2)} refunded to your account.`
            : 'Your order has been cancelled.',
        });
      }

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'ORDER_CANCELLED',
        entity: 'order',
        entityId: orderId,
        details: { token: current.token, reasonCode, refunded, prepStarted: current.prepStarted },
      });

      return { studentId: current.studentId, token: current.token, refunded };
    });

    const order = await loadSingleOrder(orderId);
    broadcastEvent(
      'order:updated',
      { roles: ['staff', 'admin'], userIds: meta.studentId ? [meta.studentId] : [] },
      { orderId, token: meta.token, status: 'cancelled' },
    );
    broadcastEvent('menu:updated', { public: true });
    if (meta.refunded && meta.studentId) {
      broadcastEvent('wallet:updated', { userIds: [meta.studentId] });
    }
    res.json({ order, message: meta.refunded ? 'Order cancelled and refunded.' : 'Order cancelled.' });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/orders/:id/expire — Missed pickup expiry (FR-H07/FR-H08/BR-23) */
router.post(
  '/:id/expire',
  requireAuth,
  requirePermission('ORDER_STATUS'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const orderId = String(req.params.id);
      const forceDemo = Boolean((req.body as Record<string, unknown>)?.forceDemo);

      const meta = await db.transaction(async (tx) => {
        const settings = await loadSettings(tx);
        const rows = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
        const current = rows[0];
        if (!current) {
          throw new AppError('ORDER_NOT_FOUND', 'Order not found.', 404);
        }
        if (current.expiryProcessed) {
          throw new AppError('INVALID_STATUS_TRANSITION', 'Expiry has already been processed for this order.', 409);
        }
        if (current.status !== 'ready') {
          throw new AppError('INVALID_STATUS_TRANSITION', 'Only Ready orders can be expired for missed pickup.', 409);
        }

        if (forceDemo) {
          if (!settings.demoMode) {
            throw new AppError(
              'DEMO_MODE_REQUIRED',
              'Force-expiring before the grace period requires Track B demo mode to be enabled.',
              403,
            );
          }
        } else {
          const readyMs = current.readyAt ? current.readyAt.getTime() : current.updatedAt.getTime();
          const graceMs = (settings.gracePeriodMinutes || 15) * 60_000;
          if (Date.now() - readyMs < graceMs) {
            throw new AppError(
              'INVALID_STATUS_TRANSITION',
              `Grace period of ${settings.gracePeriodMinutes} minute(s) has not elapsed yet.`,
              409,
            );
          }
        }

        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
        const now = new Date();
        const today = getOperatingDate();
        const isPaid = current.paymentStatus === 'paid';
        const nextStatus: OrderStatus = isPaid ? 'missed_pickup' : 'cancelled';
        let refundAmount = 0;
        let retainedAmount = 0;
        let restockedAny = false;
        let wastedAny = false;

        // Wallet 80% refund for paid wallet orders (20% retained)
        if (isPaid && current.paymentMethod === 'wallet' && current.studentId) {
          const total = toMoney(current.total);
          refundAmount = toMoney(total * 0.8);
          retainedAmount = toMoney(total - refundAmount);
          const walletRows = await tx
            .select()
            .from(wallets)
            .where(eq(wallets.studentId, current.studentId))
            .for('update');
          if (walletRows[0]) {
            const nextBal = toMoney(toMoney(walletRows[0].balance) + refundAmount);
            const inserted = await tx
              .insert(walletLedger)
              .values({
                id: makeServerId('wt'),
                studentId: current.studentId,
                type: 'refund',
                amount: moneyStr(refundAmount),
                balanceAfter: moneyStr(nextBal),
                reference: current.token,
                reason: `80% missed-pickup refund (${current.token}); 20% (₹${retainedAmount.toFixed(2)}) retained`,
                idempotencyKey: `expiry_refund_${orderId}`,
                actorId: actor.id,
                createdAt: now,
              })
              .onConflictDoNothing()
              .returning({ id: walletLedger.id });
            if (inserted.length > 0) {
              await tx
                .update(wallets)
                .set({ balance: moneyStr(nextBal), version: walletRows[0].version + 1, updatedAt: now })
                .where(eq(wallets.studentId, current.studentId));
            }
          }
        }

        // Restock unprepped restock-eligible snacks; log wastage for everything else
        for (const item of items) {
          if (!current.prepStarted && item.isRestockEligible) {
            const mRows = await tx
              .select()
              .from(menuItems)
              .where(eq(menuItems.id, item.foodItemId))
              .for('update');
            if (mRows[0]) {
              await tx
                .update(menuItems)
                .set({ stockCount: mRows[0].stockCount + item.quantity, updatedAt: now })
                .where(eq(menuItems.id, mRows[0].id));
            }
            await tx.insert(stockTransactions).values({
              id: makeServerId('sm'),
              targetType: 'menu_item',
              targetId: item.foodItemId,
              targetName: item.nameSnapshot,
              type: 'restock',
              delta: item.quantity,
              unit: 'portions',
              reason: `Missed pickup restock — sealed snack (${current.token})`,
              actorLabel: actor.name,
              orderId,
              createdAt: now,
            });
            restockedAny = true;
          } else {
            await tx.insert(wastageRecords).values({
              id: makeServerId('wst'),
              date: today,
              foodItemId: item.foodItemId,
              foodItemName: item.nameSnapshot,
              portions: item.quantity,
              estimatedCost: moneyStr(toMoney(item.unitPrice) * item.quantity),
              reason: `Missed pickup after grace period (${current.token})`,
              actorId: actor.id,
              actorLabel: actor.name,
              createdAt: now,
            });
            wastedAny = true;
          }
        }

        const missedResolution =
          refundAmount > 0
            ? 'refunded_80'
            : restockedAny && !wastedAny
              ? 'restocked'
              : 'wastage_logged';

        await tx
          .update(orders)
          .set({
            status: nextStatus,
            expiryProcessed: true,
            missedResolution,
            paymentStatus: refundAmount > 0 ? 'refunded' : !isPaid ? 'failed' : current.paymentStatus,
            version: current.version + 1,
            updatedAt: now,
          })
          .where(eq(orders.id, orderId));

        await tx.insert(orderStatusHistory).values({
          id: makeServerId('osh'),
          orderId,
          status: nextStatus,
          actorLabel: actor.name,
          note: forceDemo
            ? `Expired via demo fast-forward (${missedResolution})`
            : `Grace period elapsed (${missedResolution})`,
          changedAt: now,
        });

        if (current.studentId) {
          await createNotification(tx, {
            targetRole: 'student',
            userId: current.studentId,
            type: 'pickup',
            title: isPaid
              ? `Missed pickup — ${current.token}`
              : `Unpaid order ${current.token} expired`,
            message:
              refundAmount > 0
                ? `80% refund (₹${refundAmount.toFixed(2)}) credited; 20% retained per policy.`
                : isPaid
                  ? 'Order passed its pickup grace period.'
                  : 'Unpaid counter order was cancelled after the grace period.',
          });
        }

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'ORDER_EXPIRED',
          entity: 'order',
          entityId: orderId,
          details: {
            token: current.token,
            forceDemo,
            nextStatus,
            refundAmount,
            retainedAmount,
            restockedAny,
            wastedAny,
          },
        });

        return {
          studentId: current.studentId,
          token: current.token,
          nextStatus,
          refundAmount,
          retainedAmount,
          restockedAny,
          wastedAny,
        };
      });

      const order = await loadSingleOrder(orderId);
      broadcastEvent(
        'order:updated',
        { roles: ['staff', 'admin'], userIds: meta.studentId ? [meta.studentId] : [] },
        { orderId, token: meta.token, status: meta.nextStatus },
      );
      if (meta.restockedAny) {
        broadcastEvent('menu:updated', { public: true });
      }
      if (meta.refundAmount > 0 && meta.studentId) {
        broadcastEvent('wallet:updated', { userIds: [meta.studentId] });
      }
      res.json({
        order,
        refundAmount: meta.refundAmount,
        retainedAmount: meta.retainedAmount,
        restocked: meta.restockedAny,
        wastageLogged: meta.wastedAny,
        message:
          meta.refundAmount > 0
            ? `Expired ${meta.token}. ₹${meta.refundAmount.toFixed(2)} (80%) refunded.`
            : meta.restockedAny
              ? `Expired ${meta.token} and restocked sealed snack items.`
              : `Expired ${meta.token} and logged wastage.`,
      });
    } catch (err) {
      next(err);
    }
  },
);

/** Shared handler for POST /api/v1/orders/verify-token and POST /api/v1/tokens/verify */
export async function verifyTokenHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    let rawToken = String(body.token ?? body.tokenInput ?? '').trim();
    let signature = typeof body.signature === 'string' ? body.signature.trim() : '';
    const recordCashIfPending = Boolean(body.recordCashIfPending);

    // Support scanned JSON or pipe-delimited "TOKEN|SIGNATURE" payloads
    if (rawToken.startsWith('{') && rawToken.endsWith('}')) {
      try {
        const parsed = JSON.parse(rawToken) as { token?: string; sig?: string; signature?: string };
        rawToken = String(parsed.token ?? '').trim();
        signature = signature || String(parsed.sig ?? parsed.signature ?? '').trim();
      } catch {
        // Leave as-is
      }
    } else if (rawToken.includes('|')) {
      const [tPart, sPart] = rawToken.split('|');
      rawToken = (tPart ?? '').trim();
      signature = signature || (sPart ?? '').trim();
    }

    const normalized = rawToken.toUpperCase();
    if (!normalized) {
      res.json({ state: 'invalid', message: 'Enter or scan a pickup token.' });
      return;
    }

    const today = getOperatingDate();
    let candidates = await db
      .select()
      .from(orders)
      .where(and(eq(orders.token, normalized), eq(orders.tokenDate, today)))
      .orderBy(desc(orders.createdAt))
      .limit(1);
    if (candidates.length === 0) {
      candidates = await db
        .select()
        .from(orders)
        .where(eq(orders.token, normalized))
        .orderBy(desc(orders.createdAt))
        .limit(1);
    }

    const match = candidates[0];
    if (!match) {
      res.json({ state: 'invalid', message: `No order found for token ${normalized}.` });
      return;
    }

    if (signature && match.qrSignature) {
      const sigOk =
        verifyTokenQr(match.canteenId, match.tokenDate, match.token, signature) ||
        signature === match.qrSignature;
      if (!sigOk) {
        res.json({ state: 'invalid', message: `QR signature invalid for token ${normalized}.` });
        return;
      }
    }

    if (match.status === 'collected') {
      const hydrated = (await hydrateOrders([match]))[0];
      res.json({ state: 'already_used', message: `${match.token} was already collected.`, order: hydrated });
      return;
    }
    if (match.status === 'cancelled' || match.status === 'missed_pickup' || match.status === 'failed') {
      const hydrated = (await hydrateOrders([match]))[0];
      res.json({
        state: 'inactive',
        message: `${match.token} is ${match.status.replace('_', ' ')} and cannot be collected.`,
        order: hydrated,
      });
      return;
    }
    if (match.status !== 'ready') {
      const hydrated = (await hydrateOrders([match]))[0];
      res.json({
        state: 'not_ready',
        message: `${match.token} is currently ${match.status}. Mark it Ready before handover.`,
        order: hydrated,
      });
      return;
    }

    const cashRecorded = await db.transaction(async (tx) => {
      const locked = await tx.select().from(orders).where(eq(orders.id, match.id)).for('update');
      const current = locked[0];
      if (!current || current.status !== 'ready') return false;
      const now = new Date();
      let paidNow = false;

      if (recordCashIfPending && current.paymentStatus === 'pending') {
        await tx
          .update(payments)
          .set({ status: 'paid', recordedBy: actor.name, note: 'Collected at pickup handover' })
          .where(eq(payments.orderId, current.id));
        paidNow = true;
      }

      await tx
        .update(orders)
        .set({
          status: 'collected',
          paymentStatus: paidNow ? 'paid' : current.paymentStatus,
          version: current.version + 1,
          updatedAt: now,
        })
        .where(eq(orders.id, current.id));

      await tx.insert(orderStatusHistory).values({
        id: makeServerId('osh'),
        orderId: current.id,
        status: 'collected',
        actorLabel: actor.name,
        note: paidNow ? 'Verified at counter · cash payment recorded' : 'Verified and handed over at counter',
        changedAt: now,
      });

      if (current.studentId) {
        await createNotification(tx, {
          targetRole: 'student',
          userId: current.studentId,
          type: 'order',
          title: `Token ${current.token} collected`,
          message: 'Enjoy your meal! You can now rate this order from Order History.',
        });
      }

      await writeAudit(tx, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'TOKEN_VERIFIED',
        entity: 'order',
        entityId: current.id,
        details: { token: current.token, signed: Boolean(signature), cashRecorded: paidNow },
      });

      return paidNow;
    });

    const updated = await loadSingleOrder(match.id);
    broadcastEvent(
      'order:updated',
      { roles: ['staff', 'admin'], userIds: match.studentId ? [match.studentId] : [] },
      { orderId: match.id, token: match.token, status: 'collected' },
    );
    res.json({
      state: 'collected',
      message: cashRecorded
        ? `${match.token} verified, payment recorded, and marked collected.`
        : `${match.token} verified and marked collected.`,
      order: updated,
    });
  } catch (err) {
    next(err);
  }
}

router.post('/verify-token', requireAuth, requirePermission('ORDER_STATUS'), verifyTokenHandler);

export default router;
