import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { getOperatingDate, moneyStr } from '../../server/errors.ts';
import { createInitialSeedData } from '../data/seed.ts';
import { hashSecret, signTokenQr } from './crypto.ts';
import { db, pool } from './index.ts';
import {
  announcements,
  auditLogs,
  canteens,
  cardCheckIns,
  cardPins,
  categories,
  complaints,
  feedback,
  idCards,
  ingredients,
  menuItems,
  notifications,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  pickupSlots,
  priceHistory,
  profiles,
  sessions,
  stalls,
  stockTransactions,
  systemSettings,
  tokenCounters,
  walletLedger,
  wallets,
  wastageRecords,
} from './schema.ts';

export async function seedDatabase(options: { reset?: boolean } = {}): Promise<{ seeded: boolean }> {
  const { reset = false } = options;

  const existing = await db.select({ count: sql<number>`count(*)::int` }).from(canteens);
  if (!reset && (existing[0]?.count ?? 0) > 0) {
    return { seeded: false };
  }

  const data = createInitialSeedData();
  const defaultPinHash = await hashSecret('1234');
  const today = getOperatingDate();

  await db.transaction(async (tx) => {
    if (reset) {
      await tx.delete(sessions);
      await tx.delete(feedback);
      await tx.delete(complaints);
      await tx.delete(announcements);
      await tx.delete(notifications);
      await tx.delete(wastageRecords);
      await tx.delete(stockTransactions);
      await tx.delete(ingredients);
      await tx.delete(payments);
      await tx.delete(orderStatusHistory);
      await tx.delete(orderItems);
      await tx.delete(orders);
      await tx.delete(tokenCounters);
      await tx.delete(priceHistory);
      await tx.delete(menuItems);
      await tx.delete(pickupSlots);
      await tx.delete(categories);
      await tx.delete(stalls);
      await tx.delete(cardCheckIns);
      await tx.delete(cardPins);
      await tx.delete(idCards);
      await tx.delete(walletLedger);
      await tx.delete(wallets);
      await tx.delete(profiles).where(sql`${profiles.firebaseUid} IS NULL`);
    }

    await tx
      .insert(canteens)
      .values({
        id: data.canteen.id,
        code: data.canteen.code,
        name: data.canteen.name,
        location: data.canteen.location,
        operatingStart: data.canteen.operatingStart,
        operatingEnd: data.canteen.operatingEnd,
        dailyTokenLimit: data.canteen.dailyTokenLimit,
        isActive: data.canteen.isActive,
      })
      .onConflictDoNothing();

    for (const s of data.stalls) {
      await tx
        .insert(stalls)
        .values({
          id: s.id,
          canteenId: s.canteenId,
          name: s.name,
          category: s.category,
          description: s.description,
          imageUrl: s.imageUrl,
          openingTime: s.openingTime,
          closingTime: s.closingTime,
          prepCapacityPerPeriod: s.prepCapacityPerPeriod,
          popularityScore: s.popularityScore,
          historicalDemandIndex: s.historicalDemandIndex,
          isActive: s.isActive,
        })
        .onConflictDoNothing();
    }

    for (const c of data.categories) {
      await tx
        .insert(categories)
        .values({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description ?? null,
          requiresLunchCheckIn: Boolean(c.requiresLunchCheckIn),
        })
        .onConflictDoNothing();
    }

    for (const slot of data.pickupSlots) {
      await tx
        .insert(pickupSlots)
        .values({
          id: slot.id,
          canteenId: slot.canteenId,
          slotTime: slot.slotTime,
          label: slot.label,
          maxPortions: slot.maxPortions,
          portionsBooked: slot.portionsBooked,
          maxOrders: slot.maxOrders ?? null,
          isActive: slot.isActive,
        })
        .onConflictDoNothing();
    }

    for (const item of data.menuItems) {
      await tx
        .insert(menuItems)
        .values({
          id: item.id,
          stallId: item.stallId,
          categoryId: item.categoryId,
          name: item.name,
          tamilName: item.tamilName ?? null,
          description: item.description,
          imageUrl: item.imageUrl ?? null,
          price: moneyStr(item.price),
          prepMinutes: item.prepMinutes,
          stockCount: item.stockCount,
          dailyCap: item.dailyCap ?? null,
          manualAvailable: item.manualAvailable,
          isArchived: Boolean(item.isArchived),
          isRestockEligible: item.isRestockEligible,
          requiresLunchCheckIn: item.requiresLunchCheckIn,
          isFeatured: Boolean(item.isFeatured),
          dietaryTags: item.dietaryTags,
          allergens: item.allergens,
          version: item.version,
        })
        .onConflictDoNothing();
    }

    for (const stu of data.students) {
      await tx
        .insert(profiles)
        .values({
          id: stu.id,
          email: stu.email.toLowerCase(),
          name: stu.name,
          role: 'student',
          status: stu.status,
          rollNumber: stu.rollNumber,
          department: stu.department,
          canteenId: data.canteen.id,
          dietaryPreferences: stu.dietaryPreferences,
          preferences: stu.preferences,
          isSandboxDemo: true,
          createdAt: new Date(stu.createdAt),
        })
        .onConflictDoNothing();

      await tx
        .insert(idCards)
        .values({
          id: stu.idCard.id,
          studentId: stu.id,
          cardUid: stu.idCard.cardUid,
          isFrozen: stu.idCard.isFrozen,
          lastCheckInAt: stu.idCard.lastCheckInAt ? new Date(stu.idCard.lastCheckInAt) : null,
          failedPinAttempts: 0,
          lockedUntil: null,
        })
        .onConflictDoNothing();

      await tx
        .insert(cardPins)
        .values({
          cardId: stu.idCard.id,
          pinHash: defaultPinHash,
        })
        .onConflictDoNothing();

      if (stu.idCard.lastCheckInAt) {
        await tx
          .insert(cardCheckIns)
          .values({
            id: `chk-seed-${stu.id}`,
            cardId: stu.idCard.id,
            studentId: stu.id,
            canteenId: data.canteen.id,
            checkedInAt: new Date(stu.idCard.lastCheckInAt),
          })
          .onConflictDoNothing();
      }
    }

    for (const st of data.staff) {
      await tx
        .insert(profiles)
        .values({
          id: st.id,
          email: st.email.toLowerCase(),
          name: st.name,
          role: 'staff',
          status: st.status,
          canteenId: st.canteenId,
          permissions: st.permissions,
          assignedStallIds: st.assignedStallIds,
          isSandboxDemo: true,
          createdAt: new Date(st.createdAt),
        })
        .onConflictDoNothing();
    }

    await tx
      .insert(profiles)
      .values({
        id: data.admin.id,
        email: data.admin.email.toLowerCase(),
        name: data.admin.name,
        role: 'admin',
        status: data.admin.status,
        canteenId: data.canteen.id,
        mfaEnabled: data.admin.mfaEnabled,
        isSandboxDemo: true,
        createdAt: new Date(data.admin.createdAt),
      })
      .onConflictDoNothing();

    for (const wallet of Object.values(data.wallets)) {
      await tx
        .insert(wallets)
        .values({
          studentId: wallet.studentId,
          balance: moneyStr(wallet.balance),
          maxBalance: moneyStr(wallet.maxBalance),
          version: wallet.version,
        })
        .onConflictDoNothing();
    }

    for (const wt of data.walletTransactions) {
      await tx
        .insert(walletLedger)
        .values({
          id: wt.id,
          studentId: wt.studentId,
          type: wt.type,
          amount: moneyStr(wt.amount),
          balanceAfter: moneyStr(wt.balanceAfter),
          reference: wt.reference,
          reason: wt.reason ?? null,
          idempotencyKey: `seed-${wt.id}`,
          createdAt: new Date(wt.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const ord of data.orders) {
      const tokenDate = getOperatingDate(new Date(ord.createdAt));
      await tx
        .insert(orders)
        .values({
          id: ord.id,
          token: ord.token,
          tokenDate,
          canteenId: ord.canteenId,
          stallId: ord.stallId,
          studentId: ord.studentId,
          studentName: ord.studentName,
          pickupSlotId: ord.pickupSlotId ?? null,
          pickupLabel: ord.pickupLabel ?? null,
          status: ord.status,
          paymentMethod: ord.paymentMethod,
          paymentStatus: ord.paymentStatus,
          subtotal: moneyStr(ord.subtotal),
          taxAmount: moneyStr(ord.taxAmount),
          total: moneyStr(ord.total),
          prepStarted: ord.prepStarted,
          readyAt: ord.readyAt ? new Date(ord.readyAt) : null,
          expiryProcessed: ord.expiryProcessed,
          missedResolution: ord.missedResolution ?? null,
          idempotencyKey: ord.idempotencyKey,
          qrSignature: signTokenQr(ord.canteenId, tokenDate, ord.token),
          onBehalf: ord.onBehalf,
          cancelReasonCode: ord.cancelReasonCode ?? null,
          cancelNote: ord.cancelNote ?? null,
          createdAt: new Date(ord.createdAt),
          updatedAt: new Date(ord.updatedAt),
        })
        .onConflictDoNothing();

      for (const oi of ord.items) {
        await tx
          .insert(orderItems)
          .values({
            id: oi.id,
            orderId: ord.id,
            foodItemId: oi.foodItemId,
            nameSnapshot: oi.nameSnapshot,
            quantity: oi.quantity,
            unitPrice: moneyStr(oi.unitPrice),
            isRestockEligible: oi.isRestockEligible,
            notes: oi.notes ?? null,
          })
          .onConflictDoNothing();
      }

      for (let i = 0; i < ord.timeline.length; i += 1) {
        const evt = ord.timeline[i];
        await tx
          .insert(orderStatusHistory)
          .values({
            id: `osh-${ord.id}-${i}`,
            orderId: ord.id,
            status: evt.status,
            actorLabel: evt.actorLabel,
            note: evt.note ?? null,
            changedAt: new Date(evt.at),
          })
          .onConflictDoNothing();
      }
    }

    await tx
      .insert(tokenCounters)
      .values({
        canteenId: data.canteen.id,
        tokenDate: today,
        lastNumber: Math.max(6, data.nextTokenSequence - 1),
      })
      .onConflictDoNothing();

    for (const pay of data.payments) {
      await tx
        .insert(payments)
        .values({
          id: pay.id,
          orderId: pay.orderId,
          tokenSnapshot: pay.tokenSnapshot,
          studentName: pay.studentName,
          method: pay.method,
          amount: moneyStr(pay.amount),
          status: pay.status,
          reference: pay.reference,
          recordedBy: pay.recordedBy ?? null,
          isSimulated: pay.isSimulated,
          note: pay.note ?? null,
          createdAt: new Date(pay.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const ing of data.ingredients) {
      await tx
        .insert(ingredients)
        .values({
          id: ing.id,
          name: ing.name,
          unit: ing.unit,
          currentStock: ing.currentStock,
          reservedStock: ing.reservedStock,
          minThreshold: ing.minThreshold,
          supplier: ing.supplier,
          updatedAt: new Date(ing.updatedAt),
        })
        .onConflictDoNothing();
    }

    for (const sm of data.stockMovements) {
      await tx
        .insert(stockTransactions)
        .values({
          id: sm.id,
          targetType: sm.targetType,
          targetId: sm.targetId,
          targetName: sm.targetName,
          type: sm.type,
          delta: sm.delta,
          unit: sm.unit,
          reason: sm.reason,
          actorLabel: sm.actorLabel,
          orderId: sm.orderId ?? null,
          createdAt: new Date(sm.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const w of data.wastageRecords) {
      await tx
        .insert(wastageRecords)
        .values({
          id: w.id,
          date: w.date,
          foodItemId: w.foodItemId,
          foodItemName: w.foodItemName,
          portions: w.portions,
          estimatedCost: moneyStr(w.estimatedCost),
          reason: w.reason,
          actorId: w.actorId,
          actorLabel: w.actorLabel,
          createdAt: new Date(w.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const n of data.notifications) {
      await tx
        .insert(notifications)
        .values({
          id: n.id,
          targetRole: n.targetRole,
          userId: n.userId ?? null,
          type: n.type,
          title: n.title,
          message: n.message,
          isRead: n.isRead,
          createdAt: new Date(n.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const a of data.announcements) {
      await tx
        .insert(announcements)
        .values({
          id: a.id,
          title: a.title,
          message: a.message,
          audience: a.audience,
          publishedBy: a.publishedBy,
          publishedAt: new Date(a.publishedAt),
        })
        .onConflictDoNothing();
    }

    for (const c of data.complaints) {
      await tx
        .insert(complaints)
        .values({
          id: c.id,
          studentId: c.studentId,
          studentName: c.studentName,
          orderId: c.orderId ?? null,
          tokenSnapshot: c.tokenSnapshot ?? null,
          stallId: c.stallId ?? null,
          category: c.category,
          priority: c.priority,
          description: c.description,
          status: c.status,
          assigneeName: c.assigneeName ?? null,
          resolution: c.resolution ?? null,
          internalNote: c.internalNote ?? null,
          createdAt: new Date(c.createdAt),
          updatedAt: new Date(c.updatedAt),
        })
        .onConflictDoNothing();
    }

    for (const fb of data.feedback) {
      await tx
        .insert(feedback)
        .values({
          id: fb.id,
          orderId: fb.orderId,
          tokenSnapshot: fb.tokenSnapshot,
          studentId: fb.studentId,
          studentName: fb.studentName,
          stallId: fb.stallId,
          rating: fb.rating,
          comment: fb.comment,
          createdAt: new Date(fb.createdAt),
        })
        .onConflictDoNothing();
    }

    for (const ph of data.priceHistory) {
      await tx
        .insert(priceHistory)
        .values({
          id: ph.id,
          foodItemId: ph.foodItemId,
          foodItemName: ph.foodItemName,
          oldPrice: moneyStr(ph.oldPrice),
          newPrice: moneyStr(ph.newPrice),
          changedBy: ph.changedBy,
          approvedBy: ph.approvedBy ?? null,
          source: ph.source,
          effectiveAt: new Date(ph.effectiveAt),
        })
        .onConflictDoNothing();
    }

    await tx
      .insert(systemSettings)
      .values({
        key: 'app_settings',
        value: data.settings,
        updatedBy: data.admin.id,
      })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { value: data.settings, updatedAt: new Date() },
      });

    for (const aud of data.auditLogs) {
      await tx
        .insert(auditLogs)
        .values({
          id: aud.id,
          actorId: aud.actorId,
          actorLabel: aud.actorLabel,
          action: aud.action,
          entity: aud.entity,
          entityId: aud.entityId,
          details: aud.details,
          createdAt: new Date(aud.createdAt),
        })
        .onConflictDoNothing();
    }
  });

  return { seeded: true };
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isCli) {
  const reset = process.argv.includes('--reset');
  seedDatabase({ reset })
    .then((res) => {
      console.log(res.seeded ? 'Seeded Namma Canteen database.' : 'Database already seeded.');
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
