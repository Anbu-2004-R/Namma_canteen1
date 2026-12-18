export type UserRole = 'student' | 'staff' | 'admin';

export type AccountStatus = 'active' | 'suspended' | 'offboarded';

export type DeliveryTrack = 'track-b' | 'track-b-demo' | 'track-a-r1' | 'track-a-r2';

export type PermissionCode =
  | 'ORDER_STATUS'
  | 'ORDER_ON_BEHALF'
  | 'ORDER_CANCEL'
  | 'CASH_RECORD'
  | 'AVAILABILITY_TOGGLE'
  | 'MENU_EDIT'
  | 'STOCK_EDIT'
  | 'PRICE_EDIT'
  | 'PRICE_PROPOSE'
  | 'PRICE_APPROVE'
  | 'REPORT_VIEW'
  | 'FEEDBACK_VIEW'
  | 'COMPLAINT_HANDLE'
  | 'DAY_CLOSE'
  | 'DAY_REVIEW'
  | 'USER_MANAGE'
  | 'SETTINGS_EDIT'
  | 'AUDIT_VIEW';

export const ALL_PERMISSION_CODES: readonly {
  code: PermissionCode;
  label: string;
  defaultStaff: boolean;
  release: 'R1' | 'R2';
}[] = [
  { code: 'ORDER_STATUS', label: 'Advance order statuses and verify tokens', defaultStaff: true, release: 'R1' },
  { code: 'ORDER_ON_BEHALF', label: 'Place walk-in or help-desk orders', defaultStaff: true, release: 'R1' },
  { code: 'ORDER_CANCEL', label: 'Cancel an order with a reason code', defaultStaff: true, release: 'R1' },
  { code: 'CASH_RECORD', label: 'Record cash and card payments at the counter', defaultStaff: true, release: 'R1' },
  { code: 'AVAILABILITY_TOGGLE', label: 'Mark menu items sold out or available', defaultStaff: true, release: 'R1' },
  { code: 'MENU_EDIT', label: 'Edit item details, category, image, and prep time', defaultStaff: true, release: 'R1' },
  { code: 'STOCK_EDIT', label: 'Record deliveries, adjustments, and wastage', defaultStaff: true, release: 'R1' },
  { code: 'PRICE_EDIT', label: 'Change menu prices directly (Admin only in R1)', defaultStaff: false, release: 'R1' },
  { code: 'PRICE_PROPOSE', label: 'Propose a price change for approval', defaultStaff: true, release: 'R2' },
  { code: 'PRICE_APPROVE', label: 'Approve or reject staff price proposals', defaultStaff: false, release: 'R2' },
  { code: 'REPORT_VIEW', label: 'View canteen reports', defaultStaff: true, release: 'R1' },
  { code: 'FEEDBACK_VIEW', label: 'View student ratings and comments', defaultStaff: true, release: 'R1' },
  { code: 'COMPLAINT_HANDLE', label: 'Manage and resolve complaint tickets', defaultStaff: false, release: 'R2' },
  { code: 'DAY_CLOSE', label: 'Submit day-end close-out summary', defaultStaff: true, release: 'R2' },
  { code: 'DAY_REVIEW', label: 'Review and approve day-end close-out', defaultStaff: false, release: 'R2' },
  { code: 'USER_MANAGE', label: 'Create, suspend, and offboard accounts', defaultStaff: false, release: 'R1' },
  { code: 'SETTINGS_EDIT', label: 'Change system settings', defaultStaff: false, release: 'R1' },
  { code: 'AUDIT_VIEW', label: 'View append-only audit logs', defaultStaff: false, release: 'R1' },
];

export interface BaseUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  createdAt: string;
}

export interface IdCard {
  id: string;
  studentId: string;
  /** Simulated in Track B (FR-H01). Plaintext PINs are never stored here. */
  cardUid: string;
  /** Legacy client-only demo digest (never populated by the server API). */
  demoPinDigest?: string;
  /** True when the card has a server-hashed scrypt PIN configured. */
  hasPin?: boolean;
  isFrozen: boolean;
  lastCheckInAt: string | null;
  failedPinAttempts: number;
  lockedUntil: string | null;
}

export interface StudentPreferences {
  spiceLevel: 'mild' | 'medium' | 'spicy';
  defaultPaymentMethod: 'wallet' | 'upi_demo' | 'cash_counter';
  notifyOrderUpdates: boolean;
  notifyAnnouncements: boolean;
  notifyPromos: boolean;
}

export interface Student extends BaseUser {
  role: 'student';
  rollNumber: string;
  department: string;
  dietaryPreferences: DietaryTag[];
  preferences: StudentPreferences;
  idCard: IdCard;
}

export interface StaffMember extends BaseUser {
  role: 'staff';
  canteenId: string;
  permissions: PermissionCode[];
  assignedStallIds: string[];
}

export interface Administrator extends BaseUser {
  role: 'admin';
  mfaEnabled: boolean;
}

export interface Canteen {
  id: string;
  code: string;
  name: string;
  location: string;
  operatingStart: string;
  operatingEnd: string;
  dailyTokenLimit: number;
  isActive: boolean;
}

export interface Stall {
  id: string;
  canteenId: string;
  name: string;
  category: string;
  description: string;
  imageUrl: string;
  openingTime: string;
  closingTime: string;
  prepCapacityPerPeriod: number;
  popularityScore: number;
  historicalDemandIndex: number;
  isActive: boolean;
}

export interface PickupSlot {
  id: string;
  canteenId: string;
  slotTime: string;
  label: string;
  maxPortions: number;
  portionsBooked: number;
  maxOrders?: number;
  isActive: boolean;
}

export type DietaryTag = 'vegetarian' | 'vegan' | 'halal' | 'jain-friendly';

export type Allergen = 'nuts' | 'dairy' | 'egg' | 'gluten' | 'seafood' | 'soy';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  requiresLunchCheckIn?: boolean;
}

export interface FoodItem {
  id: string;
  stallId: string;
  categoryId: string;
  name: string;
  tamilName?: string;
  description: string;
  imageUrl?: string;
  price: number;
  prepMinutes: number;
  /** Track B stores stock directly on menu items; Track A also tracks ingredients. */
  stockCount: number;
  dailyCap?: number;
  manualAvailable: boolean;
  isArchived?: boolean;
  /** Packaged snacks that may move Accepted -> Ready without prepStarted (FR-H11, BR-25). */
  isRestockEligible: boolean;
  requiresLunchCheckIn: boolean;
  isFeatured?: boolean;
  dietaryTags: DietaryTag[];
  allergens: Allergen[];
  version: number;
}

export interface CartItem {
  foodItemId: string;
  quantity: number;
  notes: string;
}

export type OrderStatus =
  | 'pending_payment'
  | 'received'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'collected'
  | 'cancelled'
  | 'missed_pickup'
  | 'failed';

export type PaymentMethod =
  | 'wallet'
  | 'upi_demo'
  | 'cash_counter'
  | 'card_counter'
  | 'gateway';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export interface OrderItem {
  id: string;
  orderId: string;
  foodItemId: string;
  nameSnapshot: string;
  quantity: number;
  unitPrice: number;
  isRestockEligible: boolean;
  notes?: string;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  at: string;
  actorLabel: string;
  note?: string;
}

export interface Order {
  id: string;
  token: string;
  tokenDate?: string;
  canteenId: string;
  stallId: string;
  studentId: string | null;
  studentName: string;
  pickupSlotId?: string;
  pickupLabel?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  taxAmount: number;
  total: number;
  prepStarted: boolean;
  readyAt: string | null;
  expiryProcessed: boolean;
  missedResolution?: 'pending' | 'restocked' | 'wastage_logged' | 'refunded_80';
  idempotencyKey: string;
  qrSignature?: string;
  onBehalf: boolean;
  cancelReasonCode?: string;
  cancelNote?: string;
  items: OrderItem[];
  timeline: OrderStatusEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  tokenSnapshot: string;
  studentName: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  reference: string;
  recordedBy?: string;
  isSimulated: boolean;
  note?: string;
  createdAt: string;
}

export interface Wallet {
  studentId: string;
  balance: number;
  maxBalance: number;
  version: number;
}

export type WalletTransactionType = 'top_up' | 'payment' | 'refund' | 'adjustment';

export interface WalletTransaction {
  id: string;
  studentId: string;
  type: WalletTransactionType;
  amount: number;
  balanceAfter: number;
  reference: string;
  reason?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export type StockStatus = 'sufficient' | 'running_low' | 'low_stock' | 'out_of_stock';

export interface InventoryItem {
  id: string;
  foodItemId?: string;
  name: string;
  unit: string;
  currentStock: number;
  reservedStock: number;
  minThreshold: number;
  supplier: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  targetType: 'menu_item' | 'ingredient';
  targetId: string;
  targetName: string;
  type: 'delivery' | 'adjustment' | 'order_deduction' | 'restock' | 'wastage';
  delta: number;
  unit: string;
  reason: string;
  actorLabel: string;
  orderId?: string;
  createdAt: string;
}

export interface WastageRecord {
  id: string;
  date: string;
  foodItemId: string;
  foodItemName: string;
  portions: number;
  estimatedCost: number;
  reason: string;
  actorId: string;
  actorLabel: string;
  createdAt: string;
}

export type NotificationType = 'order' | 'pickup' | 'payment' | 'stock' | 'complaint' | 'system';

export interface Notification {
  id: string;
  targetRole: UserRole | 'all';
  userId?: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  audience: 'all' | 'students' | 'staff';
  publishedBy: string;
  publishedAt: string;
}

export interface Feedback {
  id: string;
  orderId: string;
  tokenSnapshot: string;
  studentId: string;
  studentName: string;
  stallId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  createdAt: string;
}

export type ComplaintCategory =
  | 'food_quality'
  | 'hygiene'
  | 'service'
  | 'wrong_item'
  | 'payment'
  | 'other';

export type ComplaintStatus = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';

export type ComplaintPriority = 'low' | 'medium' | 'high';

export interface Complaint {
  id: string;
  studentId: string;
  studentName: string;
  orderId?: string;
  tokenSnapshot?: string;
  stallId?: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  description: string;
  status: ComplaintStatus;
  assigneeName?: string;
  resolution?: string;
  internalNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorLabel: string;
  action: string;
  entity: string;
  entityId: string;
  details: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface PriceHistoryEntry {
  id: string;
  foodItemId: string;
  foodItemName: string;
  oldPrice: number;
  newPrice: number;
  changedBy: string;
  approvedBy?: string;
  source: 'direct' | 'proposal';
  effectiveAt: string;
}

export type BreakPeriod = 'morning_recess' | 'upper_sec_recess' | 'lunch_break';
export type WeatherCondition = 'sunny' | 'cloudy' | 'rainy';
export type CampusEvent = 'regular' | 'lab_day' | 'cultural_fest' | 'exam_week';

export interface CampusContext {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  breakPeriod: BreakPeriod;
  weather: WeatherCondition;
  event: CampusEvent;
}

export interface SystemSettings {
  demoMode: boolean;
  taxRatePercent: number;
  maxWalletBalance: number;
  gracePeriodMinutes: number;
  dailyTokenLimit: number;
  lowStockThreshold: number;
  lunchCheckInWindowHours: number;
  stockDeductionTrigger: 'placed' | 'accepted' | 'completed';
  closureNotice: string;
  isCanteenClosed: boolean;
}

export interface DemoSession {
  userId: string;
  role: UserRole;
  isAuthenticated: boolean;
  authSource?: 'firebase' | 'session';
}

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info' | 'warning';
  message: string;
}
