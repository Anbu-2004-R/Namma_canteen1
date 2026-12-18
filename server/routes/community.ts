import { Router } from 'express';
import { and, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { hashSecret, makeServerId } from '../../src/db/crypto.ts';
import { db } from '../../src/db/index.ts';
import {
  announcements,
  auditLogs,
  complaints,
  feedback,
  menuItems,
  notifications,
  orders,
  profiles,
  systemSettings,
} from '../../src/db/schema.ts';
import { seedDatabase } from '../../src/db/seed.ts';
import {
  hasPermission,
  requireAuth,
  requirePermission,
  requireRole,
  type AuthRequest,
} from '../../src/middleware/auth.ts';
import { ALL_PERMISSION_CODES, type PermissionCode, type SystemSettings } from '../../src/types/domain.ts';
import { AppError, getOperatingDate, toMoney } from '../errors.ts';
import { broadcastEvent } from '../realtime.ts';
import {
  buildWorkspaceSnapshot,
  createNotification,
  loadSettings,
  writeAudit,
} from '../serializers.ts';

const router = Router();
const DEFAULT_STAFF_PERMS: PermissionCode[] = ALL_PERMISSION_CODES.filter((p) => p.defaultStaff).map(
  (p) => p.code,
);

/** GET /api/v1/workspace — Full role-scoped workspace snapshot */
router.get('/workspace', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const snapshot = await buildWorkspaceSnapshot(req.actor!);
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/v1/profile — Student updates own profile & preferences */
router.patch('/profile', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = String(body.name ?? actor.name).trim().slice(0, 80);
    const department = String(body.department ?? actor.profile.department ?? 'General')
      .trim()
      .slice(0, 64);
    const dietaryPreferences = Array.isArray(body.dietaryPreferences)
      ? body.dietaryPreferences.map((d) => String(d)).slice(0, 6)
      : actor.profile.dietaryPreferences;
    const rawPrefs = (body.preferences ?? {}) as Record<string, unknown>;
    const preferences = {
      spiceLevel: (rawPrefs.spiceLevel === 'mild' || rawPrefs.spiceLevel === 'spicy'
        ? rawPrefs.spiceLevel
        : 'medium') as 'mild' | 'medium' | 'spicy',
      defaultPaymentMethod: (rawPrefs.defaultPaymentMethod === 'upi_demo' ||
      rawPrefs.defaultPaymentMethod === 'cash_counter'
        ? rawPrefs.defaultPaymentMethod
        : 'wallet') as 'wallet' | 'upi_demo' | 'cash_counter',
      notifyOrderUpdates: rawPrefs.notifyOrderUpdates !== undefined ? Boolean(rawPrefs.notifyOrderUpdates) : true,
      notifyAnnouncements: rawPrefs.notifyAnnouncements !== undefined ? Boolean(rawPrefs.notifyAnnouncements) : true,
      notifyPromos: Boolean(rawPrefs.notifyPromos),
    };

    if (name.length < 2) {
      throw new AppError('INVALID_INPUT', 'Name must be at least 2 characters.', 400);
    }

    await db
      .update(profiles)
      .set({ name, department, dietaryPreferences, preferences, updatedAt: new Date() })
      .where(eq(profiles.id, actor.id));

    res.json({ ok: true, message: 'Profile preferences saved.' });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/complaints — Student submits a complaint */
router.post('/complaints', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const category = String(body.category ?? 'other').trim().slice(0, 40);
    const description = String(body.description ?? '').trim().slice(0, 600);
    const orderId = typeof body.orderId === 'string' && body.orderId.trim() ? body.orderId.trim() : null;
    let stallId = typeof body.stallId === 'string' && body.stallId.trim() ? body.stallId.trim() : null;
    let tokenSnapshot: string | null = null;

    if (description.length < 5) {
      throw new AppError('INVALID_INPUT', 'Please describe the issue (at least 5 characters).', 400);
    }

    if (orderId) {
      const ordRows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (ordRows[0] && ordRows[0].studentId === actor.id) {
        tokenSnapshot = ordRows[0].token;
        stallId = stallId || ordRows[0].stallId;
      }
    }

    const newId = makeServerId('cmp');
    await db.insert(complaints).values({
      id: newId,
      studentId: actor.id,
      studentName: actor.name,
      orderId,
      tokenSnapshot,
      stallId,
      category,
      priority: 'medium',
      description,
      status: 'open',
    });

    await createNotification(db, {
      targetRole: 'admin',
      type: 'complaint',
      title: `New complaint (${category.replace('_', ' ')})`,
      message: `${actor.name}: ${description.slice(0, 80)}`,
    });

    broadcastEvent('state:refresh', { roles: ['admin', 'staff'], userIds: [actor.id] });
    res.status(201).json({ ok: true, id: newId, message: 'Complaint submitted. Our team will review it.' });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/v1/complaints/:id — Admin/staff updates complaint ticket */
router.patch('/complaints/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    if (actor.role !== 'admin' && !hasPermission(actor, 'COMPLAINT_HANDLE')) {
      throw new AppError('UNAUTHORIZED', 'Missing permission to handle complaints.', 403);
    }
    const id = String(req.params.id);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const existingRows = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing) throw new AppError('INVALID_INPUT', 'Complaint not found.', 404);

    const status = String(body.status ?? existing.status);
    const priority = String(body.priority ?? existing.priority);
    const resolution = typeof body.resolution === 'string' ? body.resolution.trim().slice(0, 500) : existing.resolution;
    const internalNote =
      typeof body.internalNote === 'string' ? body.internalNote.trim().slice(0, 500) : existing.internalNote;
    const assigneeName =
      typeof body.assigneeName === 'string' ? body.assigneeName.trim().slice(0, 80) : existing.assigneeName;

    await db
      .update(complaints)
      .set({ status, priority, resolution, internalNote, assigneeName, updatedAt: new Date() })
      .where(eq(complaints.id, id));

    await createNotification(db, {
      targetRole: 'student',
      userId: existing.studentId,
      type: 'complaint',
      title: `Complaint ${status.replace('_', ' ')}`,
      message: resolution || `Your complaint ticket status changed to ${status.replace('_', ' ')}.`,
    });

    broadcastEvent('state:refresh', { roles: ['admin', 'staff'], userIds: [existing.studentId] });
    res.json({ ok: true, message: 'Complaint ticket updated.' });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/feedback — Student rates a collected order once (BR-11) */
router.post('/feedback', requireAuth, requireRole('student'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = String(body.orderId ?? '').trim();
    const rating = Math.round(Number(body.rating ?? 0));
    const comment = String(body.comment ?? '').trim().slice(0, 400);

    if (!orderId || rating < 1 || rating > 5) {
      throw new AppError('INVALID_INPUT', 'Select an order and rating between 1 and 5.', 400);
    }

    const ordRows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    const order = ordRows[0];
    if (!order || order.studentId !== actor.id) {
      throw new AppError('ORDER_NOT_FOUND', 'Order not found.', 404);
    }
    if (order.status !== 'collected') {
      throw new AppError('INVALID_STATUS_TRANSITION', 'You can only rate collected orders (BR-11).', 409);
    }

    const existing = await db.select().from(feedback).where(eq(feedback.orderId, orderId)).limit(1);
    if (existing[0]) {
      throw new AppError('DUPLICATE_ORDER', 'Feedback has already been submitted for this order.', 409);
    }

    await db.insert(feedback).values({
      id: makeServerId('fb'),
      orderId,
      tokenSnapshot: order.token,
      studentId: actor.id,
      studentName: actor.name,
      stallId: order.stallId,
      rating,
      comment,
    });

    broadcastEvent('state:refresh', { roles: ['admin', 'staff'], userIds: [actor.id] });
    res.status(201).json({ ok: true, message: 'Thank you for rating your meal!' });
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/v1/notifications/:id/read */
router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const id = String(req.params.id);
    if (actor.role === 'student') {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, id), eq(notifications.userId, actor.id)));
    } else {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(notifications.id, id),
            or(
              eq(notifications.userId, actor.id),
              eq(notifications.targetRole, actor.role),
              eq(notifications.targetRole, 'all'),
            ),
          ),
        );
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/notifications/read-all */
router.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    if (actor.role === 'student') {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userId, actor.id));
    } else {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          or(
            eq(notifications.userId, actor.id),
            eq(notifications.targetRole, actor.role),
            eq(notifications.targetRole, 'all'),
          ),
        );
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** POST /api/v1/announcements — Admin publishes an announcement */
router.post('/announcements', requireAuth, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const title = String(body.title ?? '').trim().slice(0, 120);
    const message = String(body.message ?? '').trim().slice(0, 600);
    const audience =
      body.audience === 'students' || body.audience === 'staff' ? body.audience : 'all';

    if (!title || !message) {
      throw new AppError('INVALID_INPUT', 'Title and message are required.', 400);
    }

    const newId = makeServerId('ann');
    await db.insert(announcements).values({
      id: newId,
      title,
      message,
      audience,
      publishedBy: actor.name,
    });

    await createNotification(db, {
      targetRole: audience === 'students' ? 'student' : audience === 'staff' ? 'staff' : 'all',
      type: 'system',
      title,
      message,
    });

    await writeAudit(db, {
      actorId: actor.id,
      actorLabel: actor.name,
      action: 'ANNOUNCEMENT_PUBLISHED',
      entity: 'announcement',
      entityId: newId,
      details: { title, audience },
    });

    broadcastEvent('notification:created', { public: true }, { title, audience });
    res.status(201).json({ ok: true, message: 'Announcement published.' });
  } catch (err) {
    next(err);
  }
});

/** GET /api/v1/admin/dashboard — Live SQL aggregations for admin & report-view staff */
router.get(
  '/admin/dashboard',
  requireAuth,
  requirePermission('REPORT_VIEW'),
  async (_req: AuthRequest, res, next) => {
    try {
      const today = getOperatingDate();
      const settings = await loadSettings();

      const [statusRows, revenueRows, activeQueueRows, menuSummaryRows] = await Promise.all([
        db
          .select({ status: orders.status, count: sql<number>`count(*)::int` })
          .from(orders)
          .where(eq(orders.tokenDate, today))
          .groupBy(orders.status),
        db
          .select({
            method: orders.paymentMethod,
            total: sql<string>`coalesce(sum(${orders.total}), 0)`,
          })
          .from(orders)
          .where(and(eq(orders.tokenDate, today), ne(orders.status, 'cancelled')))
          .groupBy(orders.paymentMethod),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(orders)
          .where(inArray(orders.status, ['received', 'accepted', 'preparing', 'ready'])),
        db
          .select({
            soldOut: sql<number>`count(*) filter (where not ${menuItems.manualAvailable} or ${menuItems.stockCount} = 0)::int`,
            lowStock: sql<number>`count(*) filter (where ${menuItems.stockCount} > 0 and ${menuItems.stockCount} <= ${settings.lowStockThreshold})::int`,
            totalActive: sql<number>`count(*)::int`,
          })
          .from(menuItems)
          .where(eq(menuItems.isArchived, false)),
      ]);

      const byStatus: Record<string, number> = {};
      let todayOrders = 0;
      for (const r of statusRows) {
        byStatus[r.status] = r.count;
        todayOrders += r.count;
      }

      const revenueByMethod: Record<string, number> = {};
      let todayRevenue = 0;
      for (const r of revenueRows) {
        const val = toMoney(r.total);
        revenueByMethod[r.method] = val;
        todayRevenue = toMoney(todayRevenue + val);
      }

      res.json({
        date: today,
        todayOrders,
        byStatus,
        todayRevenue,
        revenueByMethod,
        activeQueue: activeQueueRows[0]?.count ?? 0,
        missedPickupsToday: byStatus['missed_pickup'] ?? 0,
        soldOutItems: menuSummaryRows[0]?.soldOut ?? 0,
        lowStockItems: menuSummaryRows[0]?.lowStock ?? 0,
        totalMenuItems: menuSummaryRows[0]?.totalActive ?? 0,
      });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/admin/users/status */
router.patch(
  '/admin/users/status',
  requireAuth,
  requirePermission('USER_MANAGE'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const userId = String(body.userId ?? '').trim();
      if (!userId) throw new AppError('INVALID_INPUT', 'User ID is required.', 400);
      if (userId === actor.id) {
        throw new AppError('INVALID_INPUT', 'You cannot suspend your own account.', 400);
      }

      const rows = await db.select().from(profiles).where(eq(profiles.id, userId)).limit(1);
      const user = rows[0];
      if (!user) throw new AppError('INVALID_INPUT', 'User not found.', 404);
      if (user.role === 'admin') {
        throw new AppError('UNAUTHORIZED', 'Administrator status cannot be modified here.', 403);
      }

      const nextStatus = user.status === 'active' ? 'suspended' : 'active';
      await db
        .update(profiles)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(profiles.id, userId));

      await writeAudit(db, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'USER_STATUS_CHANGED',
        entity: 'profile',
        entityId: userId,
        details: { email: user.email, role: user.role, status: nextStatus },
      });

      broadcastEvent('state:refresh', { roles: ['admin'] });
      res.json({ ok: true, status: nextStatus, message: `${user.name} is now ${nextStatus}.` });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/admin/staff — Create staff member */
router.post(
  '/admin/staff',
  requireAuth,
  requirePermission('USER_MANAGE'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const name = String(body.name ?? '').trim().slice(0, 80);
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = typeof body.password === 'string' && body.password.length >= 6 ? body.password : '';
      const assignedStallIds = Array.isArray(body.assignedStallIds)
        ? body.assignedStallIds.map((s) => String(s))
        : [];

      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new AppError('INVALID_INPUT', 'Enter a valid staff name and email.', 400);
      }

      const existing = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.email, email)).limit(1);
      if (existing[0]) {
        throw new AppError('INVALID_INPUT', 'An account with this email already exists.', 409);
      }

      const staffId = makeServerId('stf');
      const passwordHash = password ? await hashSecret(password) : null;
      await db.insert(profiles).values({
        id: staffId,
        email,
        passwordHash,
        name,
        role: 'staff',
        status: 'active',
        canteenId: 'canteen-1',
        permissions: DEFAULT_STAFF_PERMS,
        assignedStallIds,
        isSandboxDemo: false,
      });

      await writeAudit(db, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'STAFF_CREATED',
        entity: 'profile',
        entityId: staffId,
        details: { name, email },
      });

      broadcastEvent('state:refresh', { roles: ['admin'] });
      res.status(201).json({ ok: true, id: staffId, message: `Added staff member ${name}.` });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/admin/staff/:id/stall — Toggle stall assignment */
router.post(
  '/admin/staff/:id/stall',
  requireAuth,
  requirePermission('USER_MANAGE'),
  async (req: AuthRequest, res, next) => {
    try {
      const staffId = String(req.params.id);
      const stallId = String((req.body as Record<string, unknown>)?.stallId ?? '').trim();
      if (!stallId) throw new AppError('INVALID_INPUT', 'Stall ID is required.', 400);

      const rows = await db.select().from(profiles).where(eq(profiles.id, staffId)).limit(1);
      const staff = rows[0];
      if (!staff || staff.role !== 'staff') throw new AppError('INVALID_INPUT', 'Staff member not found.', 404);

      const current = new Set(staff.assignedStallIds ?? []);
      if (current.has(stallId)) current.delete(stallId);
      else current.add(stallId);

      await db
        .update(profiles)
        .set({ assignedStallIds: Array.from(current), updatedAt: new Date() })
        .where(eq(profiles.id, staffId));

      broadcastEvent('state:refresh', { roles: ['admin'] });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/admin/staff/:id/permission — Toggle permission code */
router.post(
  '/admin/staff/:id/permission',
  requireAuth,
  requirePermission('USER_MANAGE'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const staffId = String(req.params.id);
      const code = String((req.body as Record<string, unknown>)?.code ?? '').trim() as PermissionCode;
      if (!ALL_PERMISSION_CODES.some((p) => p.code === code)) {
        throw new AppError('INVALID_INPUT', 'Unknown permission code.', 400);
      }

      const rows = await db.select().from(profiles).where(eq(profiles.id, staffId)).limit(1);
      const staff = rows[0];
      if (!staff || staff.role !== 'staff') throw new AppError('INVALID_INPUT', 'Staff member not found.', 404);

      const current = new Set(staff.permissions ?? []);
      const granted = !current.has(code);
      if (granted) current.add(code);
      else current.delete(code);

      await db
        .update(profiles)
        .set({ permissions: Array.from(current), updatedAt: new Date() })
        .where(eq(profiles.id, staffId));

      await writeAudit(db, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: granted ? 'PERMISSION_GRANTED' : 'PERMISSION_REVOKED',
        entity: 'profile',
        entityId: staffId,
        details: { code, staffName: staff.name },
      });

      broadcastEvent('state:refresh', { roles: ['admin'], userIds: [staffId] });
      res.json({ ok: true, granted, message: `${granted ? 'Granted' : 'Revoked'} ${code} for ${staff.name}.` });
    } catch (err) {
      next(err);
    }
  },
);

/** PATCH /api/v1/admin/settings — Admin updates system settings */
router.patch(
  '/admin/settings',
  requireAuth,
  requirePermission('SETTINGS_EDIT'),
  async (req: AuthRequest, res, next) => {
    try {
      const actor = req.actor!;
      const patch = (req.body ?? {}) as Partial<SystemSettings>;
      const current = await loadSettings();
      const nextSettings: SystemSettings = {
        demoMode: patch.demoMode !== undefined ? Boolean(patch.demoMode) : current.demoMode,
        taxRatePercent:
          patch.taxRatePercent !== undefined
            ? Math.max(0, Math.min(28, Number(patch.taxRatePercent)))
            : current.taxRatePercent,
        maxWalletBalance:
          patch.maxWalletBalance !== undefined
            ? Math.max(100, Math.min(25000, Number(patch.maxWalletBalance)))
            : current.maxWalletBalance,
        gracePeriodMinutes:
          patch.gracePeriodMinutes !== undefined
            ? Math.max(1, Math.min(180, Math.round(Number(patch.gracePeriodMinutes))))
            : current.gracePeriodMinutes,
        dailyTokenLimit:
          patch.dailyTokenLimit !== undefined
            ? Math.max(10, Math.min(999, Math.round(Number(patch.dailyTokenLimit))))
            : current.dailyTokenLimit,
        lowStockThreshold:
          patch.lowStockThreshold !== undefined
            ? Math.max(1, Math.min(100, Math.round(Number(patch.lowStockThreshold))))
            : current.lowStockThreshold,
        lunchCheckInWindowHours:
          patch.lunchCheckInWindowHours !== undefined
            ? Math.max(1, Math.min(12, Math.round(Number(patch.lunchCheckInWindowHours))))
            : current.lunchCheckInWindowHours,
        stockDeductionTrigger:
          patch.stockDeductionTrigger === 'accepted' || patch.stockDeductionTrigger === 'completed'
            ? patch.stockDeductionTrigger
            : patch.stockDeductionTrigger === 'placed'
              ? 'placed'
              : current.stockDeductionTrigger,
        closureNotice:
          patch.closureNotice !== undefined
            ? String(patch.closureNotice).slice(0, 300)
            : current.closureNotice,
        isCanteenClosed:
          patch.isCanteenClosed !== undefined ? Boolean(patch.isCanteenClosed) : current.isCanteenClosed,
      };

      await db
        .insert(systemSettings)
        .values({ key: 'app_settings', value: nextSettings, updatedBy: actor.id, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value: nextSettings, updatedBy: actor.id, updatedAt: new Date() },
        });

      await writeAudit(db, {
        actorId: actor.id,
        actorLabel: actor.name,
        action: 'SETTINGS_UPDATED',
        entity: 'system_settings',
        entityId: 'app_settings',
        details: { demoMode: nextSettings.demoMode, isCanteenClosed: nextSettings.isCanteenClosed },
      });

      broadcastEvent('menu:updated', { public: true });
      res.json({ settings: nextSettings, message: 'Settings saved.' });
    } catch (err) {
      next(err);
    }
  },
);

/** POST /api/v1/admin/reset-demo — Reset seeded database records (Admin only, demoMode gated) */
router.post('/admin/reset-demo', requireAuth, requireRole('admin'), async (req: AuthRequest, res, next) => {
  try {
    const actor = req.actor!;
    const settings = await loadSettings();
    if (!settings.demoMode) {
      throw new AppError('DEMO_MODE_REQUIRED', 'Demo reset is only allowed while demo mode is enabled.', 403);
    }
    await seedDatabase({ reset: true });
    await writeAudit(db, {
      actorId: actor.id,
      actorLabel: actor.name,
      action: 'DEMO_DATA_RESET',
      entity: 'system',
      entityId: 'seed',
    });
    broadcastEvent('state:refresh', { public: true });
    res.json({ ok: true, message: 'Demo database records have been reset.' });
  } catch (err) {
    next(err);
  }
});

/** GET /api/v1/admin/audit-logs — Read-only append-only audit log */
router.get(
  '/admin/audit-logs',
  requireAuth,
  requirePermission('AUDIT_VIEW'),
  async (_req: AuthRequest, res, next) => {
    try {
      const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(250);
      res.json({
        auditLogs: rows.map((a) => ({
          id: a.id,
          actorId: a.actorId,
          actorLabel: a.actorLabel,
          action: a.action,
          entity: a.entity,
          entityId: a.entityId,
          details: a.details ?? {},
          createdAt: a.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
