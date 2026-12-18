import type {
  Administrator,
  Announcement,
  AuditLogEntry,
  Canteen,
  Category,
  Complaint,
  DemoSession,
  Feedback,
  FoodItem,
  InventoryItem,
  Notification,
  Order,
  Payment,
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
  WastageRecord,
} from '../types';

export interface PublicStats {
  activeOrders: number;
  openStalls: number;
  availableItems: number;
  totalMenuItems: number;
}

export interface SandboxAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  rollNumber: string | null;
}

export interface PublicOverviewResponse {
  canteen: Canteen;
  stalls: Stall[];
  categories: Category[];
  pickupSlots: PickupSlot[];
  menuItems: FoodItem[];
  announcements: Announcement[];
  feedback: Feedback[];
  settings: SystemSettings;
  publicStats: PublicStats;
  allowDemoAuth: boolean;
  sandboxAccounts: SandboxAccount[];
}

export interface WorkspaceSnapshotResponse {
  canteen: Canteen;
  stalls: Stall[];
  categories: Category[];
  pickupSlots: PickupSlot[];
  menuItems: FoodItem[];
  announcements: Announcement[];
  feedback: Feedback[];
  settings: SystemSettings;
  students: Student[];
  staff: StaffMember[];
  admin: Administrator;
  wallets: Record<string, Wallet>;
  walletTransactions: WalletTransaction[];
  orders: Order[];
  payments: Payment[];
  ingredients: InventoryItem[];
  stockMovements: StockMovement[];
  wastageRecords: WastageRecord[];
  notifications: Notification[];
  complaints: Complaint[];
  priceHistory: PriceHistoryEntry[];
  auditLogs: AuditLogEntry[];
  nextTokenSequence: number;
  queuePositions: Record<string, { ahead: number; estimatedWaitMinutes: number }>;
  allowDemoAuth: boolean;
  sandboxAccounts: SandboxAccount[];
  session: DemoSession;
}

export interface AdminDashboardMetrics {
  date: string;
  todayOrders: number;
  byStatus: Record<string, number>;
  todayRevenue: number;
  revenueByMethod: Record<string, number>;
  activeQueue: number;
  missedPickupsToday: number;
  soldOutItems: number;
  lowStockItems: number;
  totalMenuItems: number;
}
