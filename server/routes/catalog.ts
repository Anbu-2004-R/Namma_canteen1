import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { makeServerId } from '../../src/db/crypto.ts';
import { db } from '../../src/db/index.ts';
import {
  ingredients,
  menuItems,
  pickupSlots,
  priceHistory,
  stalls,
  stockTransactions,
  wastageRecords,
} from '../../src/db/schema.ts';
import {
  hasPermission,
  requireAuth,
  requirePermission,
  requireRole,
  type AuthRequest,
} from '../../src/middleware/auth.ts';
import { AppError, getOperatingDate, moneyStr, toMoney } from '../errors.ts';
import { broadcastEvent } from '../realtime.ts';
import {
  buildPublicOverview,
  loadCatalog,
  serializeMenuItem,
  writeAudit,
} from '../serializers.ts';

const router = Router();

/** GET /api/v1/public/overview — Public landing catalog, live counts & demo-mode info */
router.get('/public/overview', async (_req, res, next) => {
  try {
    const overview = await buildPublicOverview();
    res.json(overview);
  } catch (err) {
    next(err);
  }
});

/** GET /api/v1/menu — Public active catalog */
router.get('/menu', async (_req, res, next) => {
  try {
    const catalog = await loadCatalog();
    res.json({
      menuItems: catalog.menuItems,
      stalls: catalog.stalls,
      categories: catalog.categories,
      pickupSlots: catalog.pickupSlots,
      settings: catalog.settings,
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/menu — Create or edit a menu item (price changes on existing items require PRICE_EDIT) */
router.post(
  '/menu',
  requireAuth,
  requirePermission('MENU_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined;
      const name = String(body.name ?? '').trim().slice(0, 100);
      const tamilName = typeof body.tamilName === 'string' ? body.tamilName.trim().slice(0, 100) : null;
      const description = String(body.description ?? '').trim().slice(0, 400);
      const stallId = String(body.stallId ?? '').trim();
      const categoryId = String(body.categoryId ?? '').trim();
      const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim().slice(0, 300) : null;
      const prepMinutes = Math.max(0, Math.min(120, Math.round(Number(body.prepMinutes ?? 5))));
      const isRestockEligible = Boolean(body.isRestockEligible);
      const requiresLunchCheckIn = Boolean(body.requiresLunchCheckIn);
      const dietaryTags = Array.isArray(body.dietaryTags)
        ? body.dietaryTags.map((t) => String(t)).slice(0, 6)
        : [];
      const allergens = Array.isArray(body.allergens)
        ? body.allergens.map((a) => String(a)).slice(0, 8)
        : [];

      if (!name || !stallId || !categoryId) {
        throw new AppError('INVALID_INPUT', 'Item name, stall, and category are required.', 400);
      }

      const saved = await db.transaction(async (tx) => {
        if (id) {
          const existingRows = await tx
            .select()
            .from(menuItems)
            .where(eq(menuItems.id, id))
            .for('update');
          const existing = existingRows[0];
          if (!existing) {
            throw new AppError('ITEM_UNAVAILABLE', 'Menu item not found.', 404);
          }

          let nextPriceStr = existing.price;
          if (body.price !== undefined && body.price !== null && body.price !== '') {
            const requestedPrice = toMoney(Number(body.price));
            const currentPrice = toMoney(existing.price);
            if (requestedPrice <= 0 || requestedPrice > 5000) {
              throw new AppError('INVALID_INPUT', 'Price must be between ₹1 and ₹5,000.', 400);
            }
            if (requestedPrice !== currentPrice) {
              if (!hasPermission(actor, 'PRICE_EDIT')) {
                throw new AppError(
                  'UNAUTHORIZED',
                  'Changing menu prices requires PRICE_EDIT permission (Admin only in R1).',
                  403,
                );
              }
              nextPriceStr = moneyStr(requestedPrice);
              await tx.insert(priceHistory).values({
                id: makeServerId('ph'),
                foodItemId: id,
                foodItemName: name,
                oldPrice: existing.price,
                newPrice: nextPriceStr,
                changedBy: actor.name,
                approvedBy: actor.name,
                source: 'direct',
              });
            }
          }

          const updated = await tx
            .update(menuItems)
            .set({
              name,
              tamilName,
              description,
              stallId,
              categoryId,
              imageUrl: imageUrl || existing.imageUrl,
              prepMinutes,
              price: nextPriceStr,
              isRestockEligible,
              requiresLunchCheckIn,
              dietaryTags,
              allergens,
              version: existing.version + 1,
              updatedAt: new Date(),
            })
            .where(eq(menuItems.id, id))
            .returning();

          await writeAudit(tx, {
            actorId: actor.id,
            actorLabel: actor.name,
            action: 'MENU_ITEM_UPDATED',
            entity: 'menu_item',
            entityId: id,
            details: { name, stallId },
          });

          return updated[0];
        }

        // Create new item
        const price = toMoney(Number(body.price ?? 0));
        if (!Number.isFinite(price) || price <= 0 || price > 5000) {
          throw new AppError('INVALID_INPUT', 'Initial price must be between ₹1 and ₹5,000.', 400);
        }
        const stockCount = Math.max(0, Math.min(5000, Math.round(Number(body.stockCount ?? 20))));
        const newId = makeServerId('item');

        const inserted = await tx
          .insert(menuItems)
          .values({
            id: newId,
            stallId,
            categoryId,
            name,
            tamilName,
            description,
            imageUrl: imageUrl || null,
            price: moneyStr(price),
            prepMinutes,
            stockCount,
            manualAvailable: true,
            isArchived: false,
            isRestockEligible,
            requiresLunchCheckIn,
            isFeatured: false,
            dietaryTags,
            allergens,
            version: 1,
          })
          .returning();

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'MENU_ITEM_CREATED',
          entity: 'menu_item',
          entityId: newId,
          details: { name, price, stockCount },
        });

        return inserted[0];
      });

      broadcastEvent('menu:updated', { public: true });
      res.status(id ? 200 : 201).json({
        item: serializeMenuItem(saved),
        message: id ? `Updated ${saved.name}.` : `Added ${saved.name} to the menu.`,
      });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/menu/:id/availability */
router.patch(
  '/menu/:id/availability',
  requireAuth,
  requirePermission('AVAILABILITY_TOGGLE'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const id = String(req.params.id);
      const rows = await db.select().from(menuItems).where(eq(menuItems.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) {
        throw new AppError('ITEM_UNAVAILABLE', 'Menu item not found.', 404);
      }
      const nextAvailable = !existing.manualAvailable;
      const updated = await db
        .update(menuItems)
        .set({ manualAvailable: nextAvailable, version: existing.version + 1, updatedAt: new Date() })
        .where(eq(menuItems.id, id))
        .returning();

      await writeAudit(db, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'MENU_AVAILABILITY_TOGGLED',
        entity: 'menu_item',
        entityId: id,
        details: { name: existing.name, available: nextAvailable },
      });

      broadcastEvent('menu:updated', { public: true });
      res.json({
        item: serializeMenuItem(updated[0]),
        message: `${existing.name} marked ${nextAvailable ? 'available' : 'sold out'}.`,
      });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/menu/:id/price — Admin only in R1 (PRICE_EDIT) */
router.patch(
  '/menu/:id/price',
  requireAuth,
  requirePermission('PRICE_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const id = String(req.params.id);
      const newPrice = toMoney(Number((req.body as Record<string, unknown>)?.price ?? (req.body as Record<string, unknown>)?.newPrice));
      if (!Number.isFinite(newPrice) || newPrice <= 0 || newPrice > 5000) {
        throw new AppError('INVALID_INPUT', 'New price must be between ₹1 and ₹5,000.', 400);
      }

      const updated = await db.transaction(async (tx) => {
        const rows = await tx.select().from(menuItems).where(eq(menuItems.id, id)).for('update');
        const existing = rows[0];
        if (!existing) {
          throw new AppError('ITEM_UNAVAILABLE', 'Menu item not found.', 404);
        }
        const oldPrice = toMoney(existing.price);
        if (oldPrice === newPrice) return existing;

        const nextRows = await tx
          .update(menuItems)
          .set({ price: moneyStr(newPrice), version: existing.version + 1, updatedAt: new Date() })
          .where(eq(menuItems.id, id))
          .returning();

        await tx.insert(priceHistory).values({
          id: makeServerId('ph'),
          foodItemId: id,
          foodItemName: existing.name,
          oldPrice: existing.price,
          newPrice: moneyStr(newPrice),
          changedBy: actor.name,
          approvedBy: actor.name,
          source: 'direct',
        });

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'MENU_PRICE_UPDATED',
          entity: 'menu_item',
          entityId: id,
          details: { name: existing.name, oldPrice, newPrice },
        });

        return nextRows[0];
      });

      broadcastEvent('menu:updated', { public: true });
      res.json({
        item: serializeMenuItem(updated),
        message: `Updated ${updated.name} price to ₹${newPrice.toFixed(2)}.`,
      });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/menu/:id/stock — Add or set item stock count */
router.patch(
  '/menu/:id/stock',
  requireAuth,
  requirePermission('STOCK_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const id = String(req.params.id);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const mode = body.mode === 'set' ? 'set' : 'add';
      const value = Math.round(Number(body.value ?? body.deltaOrAbsolute ?? 0));
      const reason = String(body.reason ?? 'Stock update').trim().slice(0, 200);

      if (!Number.isFinite(value)) {
        throw new AppError('INVALID_INPUT', 'Enter a valid numeric stock value.', 400);
      }

      const updated = await db.transaction(async (tx) => {
        const rows = await tx.select().from(menuItems).where(eq(menuItems.id, id)).for('update');
        const existing = rows[0];
        if (!existing) {
          throw new AppError('ITEM_UNAVAILABLE', 'Menu item not found.', 404);
        }
        const nextStock = Math.max(0, mode === 'set' ? value : existing.stockCount + value);
        const delta = nextStock - existing.stockCount;

        const nextRows = await tx
          .update(menuItems)
          .set({ stockCount: nextStock, version: existing.version + 1, updatedAt: new Date() })
          .where(eq(menuItems.id, id))
          .returning();

        await tx.insert(stockTransactions).values({
          id: makeServerId('sm'),
          targetType: 'menu_item',
          targetId: id,
          targetName: existing.name,
          type: delta >= 0 ? 'restock' : 'adjustment',
          delta,
          unit: 'portions',
          reason,
          actorLabel: actor.name,
        });

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'MENU_STOCK_UPDATED',
          entity: 'menu_item',
          entityId: id,
          details: { name: existing.name, from: existing.stockCount, to: nextStock, reason },
        });

        return nextRows[0];
      });

      broadcastEvent('menu:updated', { public: true });
      res.json({
        item: serializeMenuItem(updated),
        message: `${updated.name} stock updated to ${updated.stockCount}.`,
      });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/menu/:id/archive */
router.patch(
  '/menu/:id/archive',
  requireAuth,
  requirePermission('MENU_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const id = String(req.params.id);
      const rows = await db.select().from(menuItems).where(eq(menuItems.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) {
        throw new AppError('ITEM_UNAVAILABLE', 'Menu item not found.', 404);
      }
      await db
        .update(menuItems)
        .set({ isArchived: true, manualAvailable: false, updatedAt: new Date() })
        .where(eq(menuItems.id, id));

      await writeAudit(db, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'MENU_ITEM_ARCHIVED',
        entity: 'menu_item',
        entityId: id,
        details: { name: existing.name },
      });

      broadcastEvent('menu:updated', { public: true });
      res.json({ ok: true, message: `${existing.name} archived.` });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/stalls — Create or update stall (Admin only) */
router.post('/stalls', requireAuth, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined;
    const name = String(body.name ?? '').trim().slice(0, 100);
    const category = String(body.category ?? 'General').trim().slice(0, 60);
    const description = String(body.description ?? '').trim().slice(0, 300);
    const imageUrl = String(body.imageUrl ?? '').trim().slice(0, 300);
    const openingTime = String(body.openingTime ?? '07:30 AM').trim().slice(0, 20);
    const closingTime = String(body.closingTime ?? '07:00 PM').trim().slice(0, 20);
    const prepCapacityPerPeriod = Math.max(1, Math.round(Number(body.prepCapacityPerPeriod ?? 20)));
    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

    if (!name) {
      throw new AppError('INVALID_INPUT', 'Stall name is required.', 400);
    }

    if (id) {
      await db
        .update(stalls)
        .set({ name, category, description, imageUrl, openingTime, closingTime, prepCapacityPerPeriod, isActive })
        .where(eq(stalls.id, id));
    } else {
      const newId = makeServerId('stall');
      await db.insert(stalls).values({
        id: newId,
        canteenId: 'canteen-1',
        name,
        category,
        description,
        imageUrl,
        openingTime,
        closingTime,
        prepCapacityPerPeriod,
        isActive,
      });
    }

    await writeAudit(db, {
      actorId: actor.id,
      actorLabel: actor.name,
      action: id ? 'STALL_UPDATED' : 'STALL_CREATED',
      entity: 'stall',
      entityId: id ?? name,
      details: { name },
    });

    broadcastEvent('menu:updated', { public: true });
    res.status(id ? 200 : 201).json({ ok: true, message: id ? `Updated stall ${name}.` : `Created stall ${name}.` });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/v1/stalls/:id/toggle */
router.patch('/stalls/:id/toggle', requireAuth, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const rows = await db.select().from(stalls).where(eq(stalls.id, id)).limit(1);
    if (!rows[0]) throw new AppError('INVALID_INPUT', 'Stall not found.', 404);
    await db.update(stalls).set({ isActive: !rows[0].isActive }).where(eq(stalls.id, id));
    broadcastEvent('menu:updated', { public: true });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/slots — Create or update pickup slot (Admin only) */
router.post('/slots', requireAuth, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined;
    const slotTime = String(body.slotTime ?? '').trim().slice(0, 20);
    const label = String(body.label ?? '').trim().slice(0, 80);
    const maxPortions = Math.max(1, Math.round(Number(body.maxPortions ?? 60)));
    const maxOrders = body.maxOrders ? Math.max(1, Math.round(Number(body.maxOrders))) : null;
    const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

    if (!slotTime || !label) {
      throw new AppError('INVALID_INPUT', 'Slot time and label are required.', 400);
    }

    if (id) {
      await db
        .update(pickupSlots)
        .set({ slotTime, label, maxPortions, maxOrders, isActive })
        .where(eq(pickupSlots.id, id));
    } else {
      await db.insert(pickupSlots).values({
        id: makeServerId('slot'),
        canteenId: 'canteen-1',
        slotTime,
        label,
        maxPortions,
        portionsBooked: 0,
        maxOrders,
        isActive,
      });
    }

    await writeAudit(db, {
      actorId: actor.id,
      actorLabel: actor.name,
      action: id ? 'SLOT_UPDATED' : 'SLOT_CREATED',
      entity: 'pickup_slot',
      entityId: id ?? label,
      details: { slotTime, label, maxPortions },
    });

    broadcastEvent('menu:updated', { public: true });
    res.status(id ? 200 : 201).json({ ok: true, message: id ? `Updated slot ${label}.` : `Added slot ${label}.` });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/v1/slots/:id/toggle */
router.patch('/slots/:id/toggle', requireAuth, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const rows = await db.select().from(pickupSlots).where(eq(pickupSlots.id, id)).limit(1);
    if (!rows[0]) throw new AppError('INVALID_INPUT', 'Pickup slot not found.', 404);
    await db.update(pickupSlots).set({ isActive: !rows[0].isActive }).where(eq(pickupSlots.id, id));
    broadcastEvent('menu:updated', { public: true });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/ingredients */
router.post(
  '/ingredients',
  requireAuth,
  requirePermission('STOCK_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = String(body.name ?? '').trim().slice(0, 100);
      const unit = String(body.unit ?? 'kg').trim().slice(0, 20);
      const currentStock = Math.max(0, Number(body.currentStock ?? 0));
      const minThreshold = Math.max(0, Number(body.minThreshold ?? 5));
      const supplier = String(body.supplier ?? '').trim().slice(0, 100);

      if (!name) throw new AppError('INVALID_INPUT', 'Ingredient name is required.', 400);

      const newId = makeServerId('ing');
      await db.insert(ingredients).values({
        id: newId,
        name,
        unit,
        currentStock,
        reservedStock: 0,
        minThreshold,
        supplier,
      });

      await db.insert(stockTransactions).values({
        id: makeServerId('sm'),
        targetType: 'ingredient',
        targetId: newId,
        targetName: name,
        type: 'delivery',
        delta: currentStock,
        unit,
        reason: 'Initial inventory entry',
        actorLabel: actor.name,
      });

      broadcastEvent('state:refresh', { roles: ['staff', 'admin'] });
      res.status(201).json({ ok: true, message: `Added ingredient ${name}.` });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/ingredients/:id/adjust */
router.patch(
  '/ingredients/:id/adjust',
  requireAuth,
  requirePermission('STOCK_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const id = String(req.params.id);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const delta = Number(body.delta ?? 0);
      const reason = String(body.reason ?? 'Adjustment').trim().slice(0, 200);
      const type = body.type === 'delivery' ? 'delivery' : 'adjustment';

      if (!Number.isFinite(delta) || delta === 0) {
        throw new AppError('INVALID_INPUT', 'Enter a non-zero quantity.', 400);
      }

      const rows = await db.select().from(ingredients).where(eq(ingredients.id, id)).limit(1);
      const existing = rows[0];
      if (!existing) throw new AppError('INVALID_INPUT', 'Ingredient not found.', 404);

      const nextStock = Math.max(0, Math.round((existing.currentStock + delta) * 100) / 100);
      await db
        .update(ingredients)
        .set({ currentStock: nextStock, updatedAt: new Date() })
        .where(eq(ingredients.id, id));

      await db.insert(stockTransactions).values({
        id: makeServerId('sm'),
        targetType: 'ingredient',
        targetId: id,
        targetName: existing.name,
        type,
        delta,
        unit: existing.unit,
        reason,
        actorLabel: actor.name,
      });

      broadcastEvent('state:refresh', { roles: ['staff', 'admin'] });
      res.json({ ok: true, message: `${existing.name} updated to ${nextStock} ${existing.unit}.` });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/wastage */
router.post(
  '/wastage',
  requireAuth,
  requirePermission('STOCK_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const foodItemId = String(body.foodItemId ?? '').trim();
      const portions = Math.round(Number(body.portions ?? 0));
      const reason = String(body.reason ?? '').trim().slice(0, 200);

      if (!foodItemId || portions < 1 || !reason) {
        throw new AppError('INVALID_INPUT', 'Select an item, portions (>= 1), and reason.', 400);
      }

      await db.transaction(async (tx) => {
        const rows = await tx.select().from(menuItems).where(eq(menuItems.id, foodItemId)).for('update');
        const item = rows[0];
        if (!item) throw new AppError('ITEM_UNAVAILABLE', 'Menu item not found.', 404);

        const nextStock = Math.max(0, item.stockCount - portions);
        await tx
          .update(menuItems)
          .set({ stockCount: nextStock, updatedAt: new Date() })
          .where(eq(menuItems.id, item.id));

        const estCost = toMoney(toMoney(item.price) * portions);
        await tx.insert(wastageRecords).values({
          id: makeServerId('wst'),
          date: getOperatingDate(),
          foodItemId: item.id,
          foodItemName: item.name,
          portions,
          estimatedCost: moneyStr(estCost),
          reason,
          actorId: actor.id,
          actorLabel: actor.name,
        });

        await tx.insert(stockTransactions).values({
          id: makeServerId('sm'),
          targetType: 'menu_item',
          targetId: item.id,
          targetName: item.name,
          type: 'wastage',
          delta: -portions,
          unit: 'portions',
          reason,
          actorLabel: actor.name,
        });

        await writeAudit(tx, {
          actorId: actor.id,
          actorLabel: actor.name,
          action: 'WASTAGE_RECORDED',
          entity: 'menu_item',
          entityId: item.id,
          details: { name: item.name, portions, estimatedCost: estCost, reason },
        });
      });

      broadcastEvent('menu:updated', { public: true });
      broadcastEvent('state:refresh', { roles: ['staff', 'admin'] });
      res.status(201).json({ ok: true, message: 'Wastage recorded and stock updated.' });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
