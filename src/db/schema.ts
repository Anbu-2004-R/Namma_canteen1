import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const canteens = pgTable('canteens', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  location: text('location').notNull(),
  operatingStart: text('operating_start').notNull().default('07:30'),
  operatingEnd: text('operating_end').notNull().default('19:30'),
  dailyTokenLimit: integer('daily_token_limit').notNull().default(900),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const profiles = pgTable(
  'profiles',
  {
    id: text('id').primaryKey(),
    firebaseUid: text('firebase_uid').unique(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    name: text('name').notNull(),
    role: text('role').notNull().default('student'),
    status: text('status').notNull().default('active'),
    rollNumber: text('roll_number'),
    department: text('department'),
    canteenId: text('canteen_id').references(() => canteens.id),
    mfaEnabled: boolean('mfa_enabled').notNull().default(false),
    dietaryPreferences: jsonb('dietary_preferences').$type<string[]>().notNull().default([]),
    preferences: jsonb('preferences')
      .$type<{
        spiceLevel: 'mild' | 'medium' | 'spicy';
        defaultPaymentMethod: 'wallet' | 'upi_demo' | 'cash_counter';
        notifyOrderUpdates: boolean;
        notifyAnnouncements: boolean;
        notifyPromos: boolean;
      }>()
      .notNull()
      .default({
        spiceLevel: 'medium',
        defaultPaymentMethod: 'wallet',
        notifyOrderUpdates: true,
        notifyAnnouncements: true,
        notifyPromos: false,
      }),
    permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
    assignedStallIds: jsonb('assigned_stall_ids').$type<string[]>().notNull().default([]),
    isSandboxDemo: boolean('is_sandbox_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_profiles_role_status').on(t.role, t.status)],
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_sessions_profile').on(t.profileId)],
);

export const wallets = pgTable('wallets', {
  studentId: text('student_id')
    .primaryKey()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  balance: numeric('balance', { precision: 12, scale: 2 }).notNull().default('0.00'),
  maxBalance: numeric('max_balance', { precision: 12, scale: 2 }).notNull().default('2000.00'),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const walletLedger = pgTable(
  'wallet_ledger',
  {
    id: text('id').primaryKey(),
    studentId: text('student_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    balanceAfter: numeric('balance_after', { precision: 12, scale: 2 }).notNull(),
    reference: text('reference').notNull(),
    reason: text('reason'),
    idempotencyKey: text('idempotency_key').unique(),
    actorId: text('actor_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_wallet_ledger_student').on(t.studentId, t.createdAt)],
);

export const idCards = pgTable('id_cards', {
  id: text('id').primaryKey(),
  studentId: text('student_id')
    .notNull()
    .unique()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  cardUid: text('card_uid').notNull().unique(),
  isFrozen: boolean('is_frozen').notNull().default(false),
  lastCheckInAt: timestamp('last_check_in_at', { withTimezone: true }),
  failedPinAttempts: integer('failed_pin_attempts').notNull().default(0),
  firstFailedAt: timestamp('first_failed_at', { withTimezone: true }),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cardPins = pgTable('card_pins', {
  cardId: text('card_id')
    .primaryKey()
    .references(() => idCards.id, { onDelete: 'cascade' }),
  pinHash: text('pin_hash').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cardCheckIns = pgTable(
  'card_check_ins',
  {
    id: text('id').primaryKey(),
    cardId: text('card_id')
      .notNull()
      .references(() => idCards.id, { onDelete: 'cascade' }),
    studentId: text('student_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    canteenId: text('canteen_id')
      .notNull()
      .references(() => canteens.id),
    checkedInAt: timestamp('checked_in_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_card_checkins_student').on(t.studentId, t.checkedInAt)],
);

export const stalls = pgTable(
  'stalls',
  {
    id: text('id').primaryKey(),
    canteenId: text('canteen_id')
      .notNull()
      .references(() => canteens.id),
    name: text('name').notNull(),
    category: text('category').notNull(),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url').notNull().default(''),
    openingTime: text('opening_time').notNull().default('07:30 AM'),
    closingTime: text('closing_time').notNull().default('07:00 PM'),
    prepCapacityPerPeriod: integer('prep_capacity_per_period').notNull().default(20),
    popularityScore: integer('popularity_score').notNull().default(80),
    historicalDemandIndex: doublePrecision('historical_demand_index').notNull().default(1.0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_stalls_canteen').on(t.canteenId)],
);

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  requiresLunchCheckIn: boolean('requires_lunch_check_in').notNull().default(false),
});

export const pickupSlots = pgTable(
  'pickup_slots',
  {
    id: text('id').primaryKey(),
    canteenId: text('canteen_id')
      .notNull()
      .references(() => canteens.id),
    slotTime: text('slot_time').notNull(),
    label: text('label').notNull(),
    maxPortions: integer('max_portions').notNull().default(60),
    portionsBooked: integer('portions_booked').notNull().default(0),
    maxOrders: integer('max_orders'),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [index('idx_pickup_slots_canteen').on(t.canteenId)],
);

export const menuItems = pgTable(
  'menu_items',
  {
    id: text('id').primaryKey(),
    stallId: text('stall_id')
      .notNull()
      .references(() => stalls.id),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    name: text('name').notNull(),
    tamilName: text('tamil_name'),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url'),
    price: numeric('price', { precision: 10, scale: 2 }).notNull(),
    prepMinutes: integer('prep_minutes').notNull().default(5),
    stockCount: integer('stock_count').notNull().default(0),
    dailyCap: integer('daily_cap'),
    manualAvailable: boolean('manual_available').notNull().default(true),
    isArchived: boolean('is_archived').notNull().default(false),
    isRestockEligible: boolean('is_restock_eligible').notNull().default(false),
    requiresLunchCheckIn: boolean('requires_lunch_check_in').notNull().default(false),
    isFeatured: boolean('is_featured').notNull().default(false),
    dietaryTags: jsonb('dietary_tags').$type<string[]>().notNull().default([]),
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_menu_items_stall_avail').on(t.stallId, t.manualAvailable)],
);

export const tokenCounters = pgTable(
  'token_counters',
  {
    canteenId: text('canteen_id')
      .notNull()
      .references(() => canteens.id),
    tokenDate: text('token_date').notNull(),
    lastNumber: integer('last_number').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.canteenId, t.tokenDate] })],
);

export const orders = pgTable(
  'orders',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull(),
    tokenDate: text('token_date').notNull(),
    canteenId: text('canteen_id')
      .notNull()
      .references(() => canteens.id),
    stallId: text('stall_id')
      .notNull()
      .references(() => stalls.id),
    studentId: text('student_id').references(() => profiles.id),
    studentName: text('student_name').notNull(),
    pickupSlotId: text('pickup_slot_id').references(() => pickupSlots.id),
    pickupLabel: text('pickup_label'),
    status: text('status').notNull().default('received'),
    paymentMethod: text('payment_method').notNull(),
    paymentStatus: text('payment_status').notNull().default('pending'),
    subtotal: numeric('subtotal', { precision: 10, scale: 2 }).notNull(),
    taxAmount: numeric('tax_amount', { precision: 10, scale: 2 }).notNull().default('0.00'),
    total: numeric('total', { precision: 10, scale: 2 }).notNull(),
    prepStarted: boolean('prep_started').notNull().default(false),
    readyAt: timestamp('ready_at', { withTimezone: true }),
    expiryProcessed: boolean('expiry_processed').notNull().default(false),
    missedResolution: text('missed_resolution'),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    qrSignature: text('qr_signature'),
    onBehalf: boolean('on_behalf').notNull().default(false),
    cancelReasonCode: text('cancel_reason_code'),
    cancelNote: text('cancel_note'),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_orders_canteen_status_created').on(t.canteenId, t.status, t.createdAt),
    index('idx_orders_student_created').on(t.studentId, t.createdAt),
    uniqueIndex('idx_orders_canteen_date_token').on(t.canteenId, t.tokenDate, t.token),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    foodItemId: text('food_item_id')
      .notNull()
      .references(() => menuItems.id),
    nameSnapshot: text('name_snapshot').notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: numeric('unit_price', { precision: 10, scale: 2 }).notNull(),
    isRestockEligible: boolean('is_restock_eligible').notNull().default(false),
    notes: text('notes'),
  },
  (t) => [index('idx_order_items_order').on(t.orderId)],
);

export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    actorLabel: text('actor_label').notNull(),
    note: text('note'),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_order_status_history_order').on(t.orderId, t.changedAt)],
);

export const payments = pgTable(
  'payments',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    tokenSnapshot: text('token_snapshot').notNull(),
    studentName: text('student_name').notNull(),
    method: text('method').notNull(),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
    status: text('status').notNull(),
    reference: text('reference').notNull(),
    recordedBy: text('recorded_by'),
    isSimulated: boolean('is_simulated').notNull().default(true),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_payments_order').on(t.orderId)],
);

export const ingredients = pgTable('ingredients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  unit: text('unit').notNull(),
  currentStock: doublePrecision('current_stock').notNull().default(0),
  reservedStock: doublePrecision('reserved_stock').notNull().default(0),
  minThreshold: doublePrecision('min_threshold').notNull().default(5),
  supplier: text('supplier').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const stockTransactions = pgTable(
  'stock_transactions',
  {
    id: text('id').primaryKey(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    targetName: text('target_name').notNull(),
    type: text('type').notNull(),
    delta: doublePrecision('delta').notNull(),
    unit: text('unit').notNull(),
    reason: text('reason').notNull(),
    actorLabel: text('actor_label').notNull(),
    orderId: text('order_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_stock_tx_created').on(t.createdAt)],
);

export const wastageRecords = pgTable(
  'wastage_records',
  {
    id: text('id').primaryKey(),
    date: text('date').notNull(),
    foodItemId: text('food_item_id')
      .notNull()
      .references(() => menuItems.id),
    foodItemName: text('food_item_name').notNull(),
    portions: integer('portions').notNull(),
    estimatedCost: numeric('estimated_cost', { precision: 10, scale: 2 }).notNull(),
    reason: text('reason').notNull(),
    actorId: text('actor_id').notNull(),
    actorLabel: text('actor_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_wastage_created').on(t.createdAt)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    targetRole: text('target_role').notNull(),
    userId: text('user_id').references(() => profiles.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_notifications_target').on(t.targetRole, t.userId, t.createdAt)],
);

export const announcements = pgTable(
  'announcements',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    audience: text('audience').notNull().default('all'),
    publishedBy: text('published_by').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_announcements_published').on(t.publishedAt)],
);

export const complaints = pgTable(
  'complaints',
  {
    id: text('id').primaryKey(),
    studentId: text('student_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    studentName: text('student_name').notNull(),
    orderId: text('order_id'),
    tokenSnapshot: text('token_snapshot'),
    stallId: text('stall_id'),
    category: text('category').notNull(),
    priority: text('priority').notNull().default('medium'),
    description: text('description').notNull(),
    status: text('status').notNull().default('open'),
    assigneeName: text('assignee_name'),
    resolution: text('resolution'),
    internalNote: text('internal_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_complaints_student').on(t.studentId, t.createdAt)],
);

export const feedback = pgTable(
  'feedback',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: 'cascade' }),
    tokenSnapshot: text('token_snapshot').notNull(),
    studentId: text('student_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    studentName: text('student_name').notNull(),
    stallId: text('stall_id').notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_feedback_stall').on(t.stallId)],
);

export const priceHistory = pgTable(
  'price_history',
  {
    id: text('id').primaryKey(),
    foodItemId: text('food_item_id')
      .notNull()
      .references(() => menuItems.id),
    foodItemName: text('food_item_name').notNull(),
    oldPrice: numeric('old_price', { precision: 10, scale: 2 }).notNull(),
    newPrice: numeric('new_price', { precision: 10, scale: 2 }).notNull(),
    changedBy: text('changed_by').notNull(),
    approvedBy: text('approved_by'),
    source: text('source').notNull().default('direct'),
    effectiveAt: timestamp('effective_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_price_history_item').on(t.foodItemId, t.effectiveAt)],
);

export const systemSettings = pgTable('system_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    actorId: text('actor_id').notNull(),
    actorLabel: text('actor_label').notNull(),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id').notNull(),
    details: jsonb('details')
      .$type<Record<string, string | number | boolean | null>>()
      .notNull()
      .default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_audit_logs_created').on(t.createdAt),
    index('idx_audit_logs_actor').on(t.actorId),
  ],
);
