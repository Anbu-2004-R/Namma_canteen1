import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { makeServerId } from '../src/db/crypto.ts';
import { db } from '../src/db/index.ts';
import {
  announcements,
  auditLogs,
  canteens,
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
  stalls,
  stockTransactions,
  systemSettings,
  tokenCounters,
  walletLedger,
  wallets,
  wastageRecords,
} from '../src/db/schema.ts';
import type { AuthenticatedActor } from '../src/middleware/auth.ts';
import type {
  AccountStatus,
  Administrator,
  Allergen,
  Announcement,
  AuditLogEntry,
  Canteen,
  Category,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  DietaryTag,
  Feedback,
  FoodItem,
  InventoryItem,
  Notification,
  NotificationType,
  Order,
  OrderItem,
  OrderStatus,
  Payment,
  PaymentMethod,
  PaymentStatus,
  PermissionCode,
  PickupSlot,
  PriceHistoryEntry,
  StaffMember,
  Stall,
  StockMovement,
  Student,
  SystemSettings,
  UserRole,
  Wallet,
  WalletTransaction,
  WalletTransactionType,
  WastageRecord,
} from '../src/types/domain.ts';
import { getOperatingDate, toMoney } from './errors.ts';

export const DEFAULT_SETTINGS: SystemSettings = {
  demoMode: true,
  taxRatePercent: 0,
  maxWalletBalance: 2000,
  gracePeriodMinutes: 15,
  dailyTokenLimit: 900,
  lowStockThreshold: 5,
  lunchCheckInWindowHours: 3,
  stockDeductionTrigger: 'placed',
  closureNotice: '',
  isCanteenClosed: false,
};

type DbLike = Pick<typeof db, 'select' | 'insert'>;

export async function loadSettings(runner: DbLike = db): Promise<SystemSettings> {
  const rows = await runner
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, 'app_settings'))
    .limit(1);
  if (!rows[0] || !rows[0].value || typeof rows[0].value !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }
  return { ...DEFAULT_SETTINGS, ...(rows[0].value as Partial<SystemSettings>) };
}

export async function writeAudit(
  runner: DbLike,
  input: {
    actorId: string;
    actorLabel: string;
    action: string;
    entity: string;
    entityId: string;
    details?: Record<string, string | number | boolean | null>;
  },
): Promise<void> {
  await runner.insert(auditLogs).values({
    id: makeServerId('aud'),
    actorId: input.actorId,
    actorLabel: input.actorLabel,
    action: input.action,
    entity: input.entity,
    entityId: input.entityId,
    details: input.details ?? {},
  });
}

export async function createNotification(
  runner: DbLike,
  input: {
    targetRole: UserRole | 'all';
    userId?: string | null;
    type: NotificationType;
    title: string;
    message: string;
  },
): Promise<void> {
  await runner.insert(notifications).values({
    id: makeServerId('not'),
    targetRole: input.targetRole,
    userId: input.userId ?? null,
    type: input.type,
    title: input.title,
    message: input.message,
    isRead: false,
  });
}

export async function hydrateOrders(orderRows: (typeof orders.$inferSelect)[]): Promise<Order[]> {
  if (orderRows.length === 0) return [];
  const ids = orderRows.map((o) => o.id);
  const [itemRows, histRows] = await Promise.all([
    db.select().from(orderItems).where(inArray(orderItems.orderId, ids)),
    db
      .select()
      .from(orderStatusHistory)
      .where(inArray(orderStatusHistory.orderId, ids))
      .orderBy(asc(orderStatusHistory.changedAt)),
  ]);

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const row of itemRows) {
    const list = itemsByOrder.get(row.orderId) ?? [];
    list.push({
      id: row.id,
      orderId: row.orderId,
      foodItemId: row.foodItemId,
      nameSnapshot: row.nameSnapshot,
      quantity: row.quantity,
      unitPrice: toMoney(row.unitPrice),
      isRestockEligible: row.isRestockEligible,
      notes: row.notes ?? undefined,
    });
    itemsByOrder.set(row.orderId, list);
  }

  const histByOrder = new Map<string, Order['timeline']>();
  for (const row of histRows) {
    const list = histByOrder.get(row.orderId) ?? [];
    list.push({
      status: row.status as OrderStatus,
      at: row.changedAt.toISOString(),
      actorLabel: row.actorLabel,
      note: row.note ?? undefined,
    });
    histByOrder.set(row.orderId, list);
  }

  return orderRows.map((row) => ({
    id: row.id,
    token: row.token,
    tokenDate: row.tokenDate,
    canteenId: row.canteenId,
    stallId: row.stallId,
    studentId: row.studentId,
    studentName: row.studentName,
    pickupSlotId: row.pickupSlotId ?? undefined,
    pickupLabel: row.pickupLabel ?? undefined,
    status: row.status as OrderStatus,
    paymentMethod: row.paymentMethod as PaymentMethod,
    paymentStatus: row.paymentStatus as PaymentStatus,
    subtotal: toMoney(row.subtotal),
    taxAmount: toMoney(row.taxAmount),
    total: toMoney(row.total),
    prepStarted: row.prepStarted,
    readyAt: row.readyAt ? row.readyAt.toISOString() : null,
    expiryProcessed: row.expiryProcessed,
    missedResolution: (row.missedResolution as Order['missedResolution']) ?? undefined,
    idempotencyKey: row.idempotencyKey,
    qrSignature: row.qrSignature ?? undefined,
    onBehalf: row.onBehalf,
    cancelReasonCode: row.cancelReasonCode ?? undefined,
    cancelNote: row.cancelNote ?? undefined,
    items: itemsByOrder.get(row.id) ?? [],
    timeline: histByOrder.get(row.id) ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function loadSingleOrder(orderId: string): Promise<Order | null> {
  const rows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!rows[0]) return null;
  const hydrated = await hydrateOrders(rows);
  return hydrated[0] ?? null;
}

export function serializeMenuItem(row: typeof menuItems.$inferSelect): FoodItem {
  return {
    id: row.id,
    stallId: row.stallId,
    categoryId: row.categoryId,
    name: row.name,
    tamilName: row.tamilName ?? undefined,
    description: row.description,
    imageUrl: row.imageUrl ?? undefined,
    price: toMoney(row.price),
    prepMinutes: row.prepMinutes,
    stockCount: row.stockCount,
    dailyCap: row.dailyCap ?? undefined,
    manualAvailable: row.manualAvailable,
    isArchived: row.isArchived,
    isRestockEligible: row.isRestockEligible,
    requiresLunchCheckIn: row.requiresLunchCheckIn,
    isFeatured: row.isFeatured,
    dietaryTags: (row.dietaryTags ?? []) as DietaryTag[],
    allergens: (row.allergens ?? []) as Allergen[],
    version: row.version,
  };
}

export async function loadCatalog() {
  const [canteenRows, stallRows, categoryRows, slotRows, menuRows, annRows, fbRows, settings] =
    await Promise.all([
      db.select().from(canteens).limit(1),
      db.select().from(stalls).orderBy(asc(stalls.name)),
      db.select().from(categories).orderBy(asc(categories.name)),
      db.select().from(pickupSlots).orderBy(asc(pickupSlots.slotTime)),
      db.select().from(menuItems).orderBy(asc(menuItems.name)),
      db.select().from(announcements).orderBy(desc(announcements.publishedAt)).limit(25),
      db.select().from(feedback).orderBy(desc(feedback.createdAt)).limit(100),
      loadSettings(),
    ]);

  const canteen: Canteen = canteenRows[0]
    ? {
        id: canteenRows[0].id,
        code: canteenRows[0].code,
        name: canteenRows[0].name,
        location: canteenRows[0].location,
        operatingStart: canteenRows[0].operatingStart,
        operatingEnd: canteenRows[0].operatingEnd,
        dailyTokenLimit: canteenRows[0].dailyTokenLimit,
        isActive: canteenRows[0].isActive,
      }
    : {
        id: 'canteen-1',
        code: 'NC',
        name: 'Central Campus Canteen',
        location: 'Main Academic Block',
        operatingStart: '07:30',
        operatingEnd: '19:30',
        dailyTokenLimit: 900,
        isActive: true,
      };

  const mappedStalls: Stall[] = stallRows.map((s) => ({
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
  }));

  const mappedCategories: Category[] = categoryRows.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description ?? undefined,
    requiresLunchCheckIn: c.requiresLunchCheckIn,
  }));

  const mappedSlots: PickupSlot[] = slotRows.map((s) => ({
    id: s.id,
    canteenId: s.canteenId,
    slotTime: s.slotTime,
    label: s.label,
    maxPortions: s.maxPortions,
    portionsBooked: s.portionsBooked,
    maxOrders: s.maxOrders ?? undefined,
    isActive: s.isActive,
  }));

  const mappedMenu = menuRows.map(serializeMenuItem);

  const mappedAnnouncements: Announcement[] = annRows.map((a) => ({
    id: a.id,
    title: a.title,
    message: a.message,
    audience: a.audience as Announcement['audience'],
    publishedBy: a.publishedBy,
    publishedAt: a.publishedAt.toISOString(),
  }));

  const mappedFeedback: Feedback[] = fbRows.map((f) => ({
    id: f.id,
    orderId: f.orderId,
    tokenSnapshot: f.tokenSnapshot,
    studentId: f.studentId,
    studentName: f.studentName,
    stallId: f.stallId,
    rating: f.rating as Feedback['rating'],
    comment: f.comment,
    createdAt: f.createdAt.toISOString(),
  }));

  return {
    canteen,
    stalls: mappedStalls,
    categories: mappedCategories,
    pickupSlots: mappedSlots,
    menuItems: mappedMenu,
    announcements: mappedAnnouncements,
    feedback: mappedFeedback,
    settings,
  };
}

export async function buildPublicOverview() {
  const catalog = await loadCatalog();
  const activeOrdersCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orders)
    .where(inArray(orders.status, ['received', 'accepted', 'preparing', 'ready', 'pending_payment']));

  const allowDemoAuth = catalog.settings.demoMode && process.env['ALLOW_DEMO_AUTH'] !== 'false';
  const sandboxAccounts = allowDemoAuth
    ? await db
        .select({
          id: profiles.id,
          name: profiles.name,
          email: profiles.email,
          role: profiles.role,
          rollNumber: profiles.rollNumber,
        })
        .from(profiles)
        .where(and(eq(profiles.isSandboxDemo, true), eq(profiles.status, 'active')))
        .orderBy(asc(profiles.role), asc(profiles.name))
    : [];

  return {
    ...catalog,
    publicStats: {
      activeOrders: activeOrdersCountRows[0]?.count ?? 0,
      openStalls: catalog.stalls.filter((s) => s.isActive).length,
      availableItems: catalog.menuItems.filter((m) => !m.isArchived && m.manualAvailable && m.stockCount > 0)
        .length,
      totalMenuItems: catalog.menuItems.filter((m) => !m.isArchived).length,
    },
    allowDemoAuth,
    sandboxAccounts,
  };
}

export async function buildWorkspaceSnapshot(actor: AuthenticatedActor) {
  const catalog = await loadCatalog();
  const today = getOperatingDate();
  const counterRows = await db
    .select()
    .from(tokenCounters)
    .where(and(eq(tokenCounters.canteenId, catalog.canteen.id), eq(tokenCounters.tokenDate, today)))
    .limit(1);
  const nextTokenSequence = (counterRows[0]?.lastNumber ?? 0) + 1;

  // Compute server-side active queue timestamps for FR-H13 wait estimation without exposing other students' orders
  const activeQueueRows = await db
    .select({ id: orders.id, createdAt: orders.createdAt, status: orders.status })
    .from(orders)
    .where(inArray(orders.status, ['received', 'accepted', 'preparing']))
    .orderBy(asc(orders.createdAt));

  const queuePositions: Record<string, { ahead: number; estimatedWaitMinutes: number }> = {};
  activeQueueRows.forEach((row, idx) => {
    queuePositions[row.id] = {
      ahead: idx,
      estimatedWaitMinutes: idx * 4 + 3,
    };
  });

  const isStaffOrAdmin = actor.role === 'staff' || actor.role === 'admin';
  const isAdmin = actor.role === 'admin';

  // Role-scoped profiles (students NEVER see other students or staff PII)
  const profileRows = isStaffOrAdmin
    ? await db.select().from(profiles).orderBy(asc(profiles.name))
    : [actor.profile];

  const cardRows = isStaffOrAdmin
    ? await db.select().from(idCards)
    : await db.select().from(idCards).where(eq(idCards.studentId, actor.id));

  const pinCardRows = isStaffOrAdmin
    ? await db.select({ cardId: cardPins.cardId }).from(cardPins)
    : cardRows.length > 0
      ? await db
          .select({ cardId: cardPins.cardId })
          .from(cardPins)
          .where(inArray(cardPins.cardId, cardRows.map((c) => c.id)))
      : [];
  const pinCardSet = new Set(pinCardRows.map((p) => p.cardId));
  const cardByStudent = new Map(cardRows.map((c) => [c.studentId, c]));

  const students: Student[] = [];
  const staffList: StaffMember[] = [];
  let adminObj: Administrator = {
    id: 'admin-default',
    name: 'Canteen Administrator',
    email: 'admin@campus.edu',
    role: 'admin',
    status: 'active',
    mfaEnabled: false,
    createdAt: new Date().toISOString(),
  };

  for (const p of profileRows) {
    if (p.role === 'student') {
      const card = cardByStudent.get(p.id);
      students.push({
        id: p.id,
        name: p.name,
        email: p.email,
        role: 'student',
        status: p.status as AccountStatus,
        rollNumber: p.rollNumber ?? 'PENDING',
        department: p.department ?? 'General',
        dietaryPreferences: (p.dietaryPreferences ?? []) as DietaryTag[],
        preferences: p.preferences ?? {
          spiceLevel: 'medium',
          defaultPaymentMethod: 'wallet',
          notifyOrderUpdates: true,
          notifyAnnouncements: true,
          notifyPromos: false,
        },
        idCard: card
          ? {
              id: card.id,
              studentId: card.studentId,
              cardUid: card.cardUid,
              hasPin: pinCardSet.has(card.id),
              isFrozen: card.isFrozen,
              lastCheckInAt: card.lastCheckInAt ? card.lastCheckInAt.toISOString() : null,
              failedPinAttempts: card.failedPinAttempts,
              lockedUntil: card.lockedUntil ? card.lockedUntil.toISOString() : null,
            }
          : {
              id: '',
              studentId: p.id,
              cardUid: 'UNASSIGNED',
              hasPin: false,
              isFrozen: false,
              lastCheckInAt: null,
              failedPinAttempts: 0,
              lockedUntil: null,
            },
        createdAt: p.createdAt.toISOString(),
      });
    } else if (p.role === 'staff') {
      staffList.push({
        id: p.id,
        name: p.name,
        email: p.email,
        role: 'staff',
        status: p.status as AccountStatus,
        canteenId: p.canteenId ?? catalog.canteen.id,
        permissions: (p.permissions ?? []) as PermissionCode[],
        assignedStallIds: p.assignedStallIds ?? [],
        createdAt: p.createdAt.toISOString(),
      });
    } else if (p.role === 'admin') {
      if (p.id === actor.id || adminObj.id === 'admin-default') {
        adminObj = {
          id: p.id,
          name: p.name,
          email: p.email,
          role: 'admin',
          status: p.status as AccountStatus,
          mfaEnabled: p.mfaEnabled,
          createdAt: p.createdAt.toISOString(),
        };
      }
    }
  }

  // Wallets & ledger
  const walletRows = isStaffOrAdmin
    ? await db.select().from(wallets)
    : await db.select().from(wallets).where(eq(wallets.studentId, actor.id));
  const walletMap: Record<string, Wallet> = {};
  for (const w of walletRows) {
    walletMap[w.studentId] = {
      studentId: w.studentId,
      balance: toMoney(w.balance),
      maxBalance: toMoney(w.maxBalance),
      version: w.version,
    };
  }

  const ledgerRows = isStaffOrAdmin
    ? await db.select().from(walletLedger).orderBy(desc(walletLedger.createdAt)).limit(200)
    : await db
        .select()
        .from(walletLedger)
        .where(eq(walletLedger.studentId, actor.id))
        .orderBy(desc(walletLedger.createdAt))
        .limit(100);
  const walletTransactions: WalletTransaction[] = ledgerRows.map((l) => ({
    id: l.id,
    studentId: l.studentId,
    type: l.type as WalletTransactionType,
    amount: toMoney(l.amount),
    balanceAfter: toMoney(l.balanceAfter),
    reference: l.reference,
    reason: l.reason ?? undefined,
    idempotencyKey: l.idempotencyKey ?? undefined,
    createdAt: l.createdAt.toISOString(),
  }));

  // Orders (strictly isolated for students per FR-H20)
  const orderRows = isStaffOrAdmin
    ? await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(200)
    : await db
        .select()
        .from(orders)
        .where(eq(orders.studentId, actor.id))
        .orderBy(desc(orders.createdAt))
        .limit(100);
  const mappedOrders = await hydrateOrders(orderRows);

  // Payments
  const paymentRows = isStaffOrAdmin
    ? await db.select().from(payments).orderBy(desc(payments.createdAt)).limit(200)
    : orderRows.length > 0
      ? await db
          .select()
          .from(payments)
          .where(inArray(payments.orderId, orderRows.map((o) => o.id)))
          .orderBy(desc(payments.createdAt))
      : [];
  const mappedPayments: Payment[] = paymentRows.map((p) => ({
    id: p.id,
    orderId: p.orderId,
    tokenSnapshot: p.tokenSnapshot,
    studentName: p.studentName,
    method: p.method as PaymentMethod,
    amount: toMoney(p.amount),
    status: p.status as PaymentStatus,
    reference: p.reference,
    recordedBy: p.recordedBy ?? undefined,
    isSimulated: p.isSimulated,
    note: p.note ?? undefined,
    createdAt: p.createdAt.toISOString(),
  }));

  // Notifications
  const notifRows =
    actor.role === 'student'
      ? await db
          .select()
          .from(notifications)
          .where(
            or(
              eq(notifications.userId, actor.id),
              and(eq(notifications.targetRole, 'all'), sql`${notifications.userId} IS NULL`),
            ),
          )
          .orderBy(desc(notifications.createdAt))
          .limit(50)
      : await db
          .select()
          .from(notifications)
          .where(
            or(
              eq(notifications.targetRole, actor.role),
              eq(notifications.targetRole, 'all'),
              eq(notifications.userId, actor.id),
            ),
          )
          .orderBy(desc(notifications.createdAt))
          .limit(100);

  const mappedNotifications: Notification[] = notifRows.map((n) => ({
    id: n.id,
    targetRole: n.targetRole as Notification['targetRole'],
    userId: n.userId ?? undefined,
    type: n.type as NotificationType,
    title: n.title,
    message: n.message,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
  }));

  // Complaints
  const complaintRows = isStaffOrAdmin
    ? await db.select().from(complaints).orderBy(desc(complaints.createdAt)).limit(100)
    : await db
        .select()
        .from(complaints)
        .where(eq(complaints.studentId, actor.id))
        .orderBy(desc(complaints.createdAt))
        .limit(50);

  const mappedComplaints: Complaint[] = complaintRows.map((c) => ({
    id: c.id,
    studentId: c.studentId,
    studentName: c.studentName,
    orderId: c.orderId ?? undefined,
    tokenSnapshot: c.tokenSnapshot ?? undefined,
    stallId: c.stallId ?? undefined,
    category: c.category as ComplaintCategory,
    priority: c.priority as ComplaintPriority,
    description: c.description,
    status: c.status as ComplaintStatus,
    assigneeName: c.assigneeName ?? undefined,
    resolution: c.resolution ?? undefined,
    internalNote: isStaffOrAdmin ? (c.internalNote ?? undefined) : undefined,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }));

  // Operational records (staff/admin only)
  const [ingRows, smRows, wastageRows, priceRows, auditRows] = await Promise.all([
    isStaffOrAdmin ? db.select().from(ingredients).orderBy(asc(ingredients.name)) : Promise.resolve([]),
    isStaffOrAdmin
      ? db.select().from(stockTransactions).orderBy(desc(stockTransactions.createdAt)).limit(150)
      : Promise.resolve([]),
    isStaffOrAdmin
      ? db.select().from(wastageRecords).orderBy(desc(wastageRecords.createdAt)).limit(100)
      : Promise.resolve([]),
    isStaffOrAdmin
      ? db.select().from(priceHistory).orderBy(desc(priceHistory.effectiveAt)).limit(100)
      : Promise.resolve([]),
    isAdmin || actor.permissions.includes('AUDIT_VIEW')
      ? db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200)
      : Promise.resolve([]),
  ]);

  const mappedIngredients: InventoryItem[] = ingRows.map((i) => ({
    id: i.id,
    name: i.name,
    unit: i.unit,
    currentStock: i.currentStock,
    reservedStock: i.reservedStock,
    minThreshold: i.minThreshold,
    supplier: i.supplier,
    updatedAt: i.updatedAt.toISOString(),
  }));

  const mappedStockMovements: StockMovement[] = smRows.map((m) => ({
    id: m.id,
    targetType: m.targetType as StockMovement['targetType'],
    targetId: m.targetId,
    targetName: m.targetName,
    type: m.type as StockMovement['type'],
    delta: m.delta,
    unit: m.unit,
    reason: m.reason,
    actorLabel: m.actorLabel,
    orderId: m.orderId ?? undefined,
    createdAt: m.createdAt.toISOString(),
  }));

  const mappedWastage: WastageRecord[] = wastageRows.map((w) => ({
    id: w.id,
    date: w.date,
    foodItemId: w.foodItemId,
    foodItemName: w.foodItemName,
    portions: w.portions,
    estimatedCost: toMoney(w.estimatedCost),
    reason: w.reason,
    actorId: w.actorId,
    actorLabel: w.actorLabel,
    createdAt: w.createdAt.toISOString(),
  }));

  const mappedPriceHistory: PriceHistoryEntry[] = priceRows.map((p) => ({
    id: p.id,
    foodItemId: p.foodItemId,
    foodItemName: p.foodItemName,
    oldPrice: toMoney(p.oldPrice),
    newPrice: toMoney(p.newPrice),
    changedBy: p.changedBy,
    approvedBy: p.approvedBy ?? undefined,
    source: p.source as PriceHistoryEntry['source'],
    effectiveAt: p.effectiveAt.toISOString(),
  }));

  const mappedAuditLogs: AuditLogEntry[] = auditRows.map((a) => ({
    id: a.id,
    actorId: a.actorId,
    actorLabel: a.actorLabel,
    action: a.action,
    entity: a.entity,
    entityId: a.entityId,
    details: a.details ?? {},
    createdAt: a.createdAt.toISOString(),
  }));

  const allowDemoAuth = catalog.settings.demoMode && process.env['ALLOW_DEMO_AUTH'] !== 'false';
  const sandboxAccounts = allowDemoAuth
    ? await db
        .select({
          id: profiles.id,
          name: profiles.name,
          email: profiles.email,
          role: profiles.role,
          rollNumber: profiles.rollNumber,
        })
        .from(profiles)
        .where(and(eq(profiles.isSandboxDemo, true), eq(profiles.status, 'active')))
        .orderBy(asc(profiles.role), asc(profiles.name))
    : [];

  return {
    ...catalog,
    students,
    staff: staffList,
    admin: adminObj,
    wallets: walletMap,
    walletTransactions,
    orders: mappedOrders,
    payments: mappedPayments,
    ingredients: mappedIngredients,
    stockMovements: mappedStockMovements,
    wastageRecords: mappedWastage,
    notifications: mappedNotifications,
    complaints: mappedComplaints,
    priceHistory: mappedPriceHistory,
    auditLogs: mappedAuditLogs,
    nextTokenSequence,
    queuePositions,
    allowDemoAuth,
    sandboxAccounts,
    session: {
      userId: actor.id,
      role: actor.role,
      isAuthenticated: true,
      authSource: actor.authSource,
    },
  };
}
