import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { AppSeedData } from '../data';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase';
import {
  ApiError,
  adminService,
  authService,
  cardService,
  createIdempotencyKey,
  getInMemorySessionToken,
  menuService,
  notificationService,
  orderService,
  profileService,
  realtimeService,
  setSessionToken,
  staffService,
  walletService,
  type PublicOverviewResponse,
  type PublicStats,
  type SandboxAccount,
  type VerifyTokenResult,
  type WorkspaceSnapshotResponse,
} from '../services';
import type {
  Allergen,
  CampusContext,
  CartItem,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  DemoSession,
  DietaryTag,
  Order,
  OrderStatus,
  PermissionCode,
  PickupSlot,
  Stall,
  Student,
  StudentPreferences,
  SystemSettings,
  ToastMessage,
  UserRole,
} from '../types';

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  code?: string;
  data?: T;
}

interface LiveAppState extends AppSeedData {
  session: DemoSession;
  cart: CartItem[];
  selectedSlotId: string;
}

const DEFAULT_CAMPUS_CONTEXT: CampusContext = {
  day: 'Wednesday',
  breakPeriod: 'lunch_break',
  weather: 'sunny',
  event: 'regular',
};

function createEmptyState(): LiveAppState {
  return {
    canteen: {
      id: 'canteen-1',
      code: 'NC',
      name: 'Central Campus Canteen',
      location: 'Main Academic Block',
      operatingStart: '07:30',
      operatingEnd: '19:30',
      dailyTokenLimit: 900,
      isActive: true,
    },
    stalls: [],
    categories: [],
    pickupSlots: [],
    menuItems: [],
    students: [],
    staff: [],
    admin: {
      id: 'admin-default',
      name: 'Canteen Administrator',
      email: 'admin@campus.edu',
      role: 'admin',
      status: 'active',
      mfaEnabled: false,
      createdAt: new Date(0).toISOString(),
    },
    wallets: {},
    walletTransactions: [],
    orders: [],
    payments: [],
    ingredients: [],
    stockMovements: [],
    wastageRecords: [],
    notifications: [],
    announcements: [],
    complaints: [],
    feedback: [],
    priceHistory: [],
    auditLogs: [],
    settings: {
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
    },
    campusContext: DEFAULT_CAMPUS_CONTEXT,
    nextTokenSequence: 1,
    session: { userId: '', role: 'student', isAuthenticated: false },
    cart: [],
    selectedSlotId: '',
  };
}

function makeToastId(): string {
  return `toast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function extractError(err: unknown): { message: string; code?: string } {
  if (err instanceof ApiError) {
    return { message: err.message, code: err.code };
  }
  if (err instanceof Error) {
    return { message: err.message };
  }
  return { message: 'Unexpected error occurred. Please try again.' };
}

export interface AppStateContextValue extends LiveAppState {
  isLoading: boolean;
  authReady: boolean;
  error: string | null;
  publicStats: PublicStats;
  allowDemoAuth: boolean;
  sandboxAccounts: SandboxAccount[];
  queuePositions: Record<string, { ahead: number; estimatedWaitMinutes: number }>;
  recentOrderIds: string[];
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  refreshWorkspace: () => Promise<void>;

  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (message: string, tone?: ToastMessage['tone']) => void;
  activeStudent: Student | null;
  activeActorLabel: string;
  cartItemCount: number;
  getUnreadNotificationCount: (role: UserRole) => number;
  isLunchCheckInValid: (student: Student | null) => boolean;
  getNextAllowedStatuses: (order: Order) => OrderStatus[];

  // Auth & session
  loginWithGoogle: () => Promise<ActionResult<{ role: UserRole }>>;
  loginDemo: (email: string, password: string) => Promise<ActionResult<{ role: UserRole }>>;
  loginAsRole: (role: UserRole, userId?: string) => Promise<ActionResult<{ role: UserRole }>>;
  registerStudent: (input: {
    name: string;
    email: string;
    rollNumber: string;
    department: string;
    password: string;
    pin: string;
  }) => Promise<ActionResult<{ role: UserRole }>>;
  logout: () => Promise<void>;
  updateStudentProfile: (input: {
    name: string;
    department: string;
    dietaryPreferences: DietaryTag[];
    preferences: StudentPreferences;
  }) => Promise<ActionResult>;

  // Context (UI-only)
  setCampusContext: (patch: Partial<CampusContext>) => void;
  setSelectedSlotId: (slotId: string) => void;

  // ID Card (FR-H01..H04)
  tapInCard: (pin: string) => Promise<ActionResult>;
  freezeCard: () => Promise<ActionResult>;
  unfreezeCard: (pin: string) => Promise<ActionResult>;
  setCardPin: (newPin: string, currentPin?: string) => Promise<ActionResult>;

  // Cart (client-side UI state; validated & priced on server at checkout)
  addToCart: (foodItemId: string, quantity?: number, notes?: string) => ActionResult;
  updateCartQty: (foodItemId: string, quantity: number) => void;
  updateCartNote: (foodItemId: string, notes: string) => void;
  removeFromCart: (foodItemId: string) => void;
  clearCart: () => void;
  reorderFromOrder: (orderId: string) => ActionResult;

  // Orders & checkout
  placeOrder: (input: {
    paymentMethod: 'wallet' | 'upi_demo' | 'cash_counter';
    pickupSlotId: string;
    idempotencyKey?: string;
  }) => Promise<ActionResult<{ order: Order }>>;
  placeWalkInOrder: (input: {
    customerName: string;
    studentId?: string | null;
    items: Array<{ foodItemId: string; quantity: number; notes?: string }>;
    paymentMethod: 'cash_counter' | 'card_counter' | 'wallet';
    pickupSlotId?: string;
  }) => Promise<ActionResult<{ order: Order }>>;
  advanceOrderStatus: (orderId: string, nextStatus: OrderStatus) => Promise<ActionResult>;
  cancelOrder: (orderId: string, reasonCode: string, note?: string) => Promise<ActionResult>;
  expireReadyOrder: (orderId: string, forceDemo: boolean) => Promise<ActionResult>;
  verifyAndCollectToken: (
    tokenInput: string,
    recordCashIfPending?: boolean,
  ) => Promise<ActionResult<VerifyTokenResult>>;

  // Wallet & payments
  topUpWallet: (amount: number) => Promise<ActionResult>;
  adjustWallet: (studentId: string, delta: number, reason: string) => Promise<ActionResult>;
  recordCounterPayment: (
    paymentId: string,
    method?: 'cash_counter' | 'card_counter',
  ) => Promise<ActionResult>;

  // Menu & pricing
  toggleItemAvailability: (itemId: string) => Promise<ActionResult>;
  saveMenuItem: (input: {
    id?: string;
    name: string;
    tamilName: string;
    description: string;
    stallId: string;
    categoryId: string;
    imageUrl: string;
    prepMinutes: number;
    isRestockEligible: boolean;
    requiresLunchCheckIn: boolean;
    dietaryTags: DietaryTag[];
    allergens: Allergen[];
    price?: number;
    stockCount?: number;
  }) => Promise<ActionResult>;
  updateMenuItemPrice: (itemId: string, newPrice: number) => Promise<ActionResult>;
  updateMenuItemStock: (
    itemId: string,
    deltaOrAbsolute: number,
    mode: 'add' | 'set',
    reason: string,
  ) => Promise<ActionResult>;
  archiveMenuItem: (itemId: string) => Promise<ActionResult>;

  // Stalls & slots
  saveStall: (
    stall: Omit<Stall, 'id' | 'canteenId' | 'popularityScore' | 'historicalDemandIndex'> & {
      id?: string;
    },
  ) => Promise<ActionResult>;
  toggleStallActive: (stallId: string) => Promise<void>;
  savePickupSlot: (
    slot: Omit<PickupSlot, 'id' | 'canteenId' | 'portionsBooked'> & { id?: string },
  ) => Promise<ActionResult>;
  toggleSlotActive: (slotId: string) => Promise<void>;

  // Inventory & wastage
  addIngredient: (input: {
    name: string;
    unit: string;
    currentStock: number;
    minThreshold: number;
    supplier: string;
  }) => Promise<ActionResult>;
  adjustIngredientStock: (
    ingredientId: string,
    delta: number,
    reason: string,
    type: 'delivery' | 'adjustment',
  ) => Promise<ActionResult>;
  recordWastage: (foodItemId: string, portions: number, reason: string) => Promise<ActionResult>;

  // Users & permissions
  toggleUserStatus: (role: 'student' | 'staff', userId: string) => Promise<ActionResult>;
  addStaffMember: (input: {
    name: string;
    email: string;
    assignedStallIds: string[];
    password?: string;
  }) => Promise<ActionResult>;
  assignStaffStall: (staffId: string, stallId: string) => Promise<void>;
  toggleStaffPermission: (staffId: string, code: PermissionCode) => Promise<ActionResult>;

  // Complaints, feedback, notifications, announcements
  submitComplaint: (input: {
    category: ComplaintCategory;
    description: string;
    orderId?: string;
    stallId?: string;
  }) => Promise<ActionResult>;
  updateComplaint: (
    complaintId: string,
    patch: {
      status: ComplaintStatus;
      priority: ComplaintPriority;
      resolution?: string;
      internalNote?: string;
      assigneeName?: string;
    },
  ) => Promise<ActionResult>;
  submitFeedback: (input: {
    orderId: string;
    rating: 1 | 2 | 3 | 4 | 5;
    comment: string;
  }) => Promise<ActionResult>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: (role: UserRole) => Promise<void>;
  publishAnnouncement: (input: {
    title: string;
    message: string;
    audience: 'all' | 'students' | 'staff';
  }) => Promise<ActionResult>;

  // Settings
  updateSettings: (patch: Partial<SystemSettings>) => Promise<void>;
  resetDemoData: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LiveAppState>(createEmptyState);
  const [isLoading, setIsLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publicStats, setPublicStats] = useState<PublicStats>({
    activeOrders: 0,
    openStalls: 0,
    availableItems: 0,
    totalMenuItems: 0,
  });
  const [allowDemoAuth, setAllowDemoAuth] = useState(false);
  const [sandboxAccounts, setSandboxAccounts] = useState<SandboxAccount[]>([]);
  const [queuePositions, setQueuePositions] = useState<
    Record<string, { ahead: number; estimatedWaitMinutes: number }>
  >({});
  const [recentOrderIds, setRecentOrderIds] = useState<string[]>([]);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const isAuthenticatedRef = useRef(false);
  const refreshTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = makeToastId();
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const applyPublicOverview = useCallback((data: PublicOverviewResponse) => {
    setPublicStats(data.publicStats);
    setAllowDemoAuth(data.allowDemoAuth);
    setSandboxAccounts(data.sandboxAccounts);
    setState((prev) => ({
      ...prev,
      canteen: data.canteen,
      stalls: data.stalls,
      categories: data.categories,
      pickupSlots: data.pickupSlots,
      menuItems: data.menuItems,
      announcements: data.announcements,
      feedback: data.feedback,
      settings: data.settings,
      selectedSlotId:
        prev.selectedSlotId && data.pickupSlots.some((s) => s.id === prev.selectedSlotId && s.isActive)
          ? prev.selectedSlotId
          : (data.pickupSlots.find((s) => s.isActive)?.id ?? ''),
    }));
  }, []);

  const applyWorkspaceSnapshot = useCallback((snap: WorkspaceSnapshotResponse) => {
    isAuthenticatedRef.current = Boolean(snap.session.isAuthenticated);
    setAllowDemoAuth(snap.allowDemoAuth);
    setSandboxAccounts(snap.sandboxAccounts);
    setQueuePositions(snap.queuePositions ?? {});
    setPublicStats({
      activeOrders: Object.keys(snap.queuePositions ?? {}).length,
      openStalls: snap.stalls.filter((s) => s.isActive).length,
      availableItems: snap.menuItems.filter((m) => !m.isArchived && m.manualAvailable && m.stockCount > 0)
        .length,
      totalMenuItems: snap.menuItems.filter((m) => !m.isArchived).length,
    });
    setState((prev) => ({
      ...prev,
      canteen: snap.canteen,
      stalls: snap.stalls,
      categories: snap.categories,
      pickupSlots: snap.pickupSlots,
      menuItems: snap.menuItems,
      students: snap.students,
      staff: snap.staff,
      admin: snap.admin,
      wallets: snap.wallets,
      walletTransactions: snap.walletTransactions,
      orders: snap.orders,
      payments: snap.payments,
      ingredients: snap.ingredients,
      stockMovements: snap.stockMovements,
      wastageRecords: snap.wastageRecords,
      notifications: snap.notifications,
      announcements: snap.announcements,
      complaints: snap.complaints,
      feedback: snap.feedback,
      priceHistory: snap.priceHistory,
      auditLogs: snap.auditLogs,
      settings: snap.settings,
      nextTokenSequence: snap.nextTokenSequence,
      session: snap.session,
      selectedSlotId:
        prev.selectedSlotId && snap.pickupSlots.some((s) => s.id === prev.selectedSlotId && s.isActive)
          ? prev.selectedSlotId
          : (snap.pickupSlots.find((s) => s.isActive)?.id ?? ''),
    }));
  }, []);

  const loadPublic = useCallback(async () => {
    const overview = await menuService.getPublicOverview();
    applyPublicOverview(overview);
  }, [applyPublicOverview]);

  const loadWorkspace = useCallback(async (): Promise<WorkspaceSnapshotResponse> => {
    const snap = await authService.getWorkspace();
    applyWorkspaceSnapshot(snap);
    return snap;
  }, [applyWorkspaceSnapshot]);

  const refreshWorkspace = useCallback(async () => {
    try {
      if (isAuthenticatedRef.current) {
        await loadWorkspace();
      } else {
        await loadPublic();
      }
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        isAuthenticatedRef.current = false;
        setSessionToken(null);
        setState((prev) => ({
          ...createEmptyState(),
          canteen: prev.canteen,
          stalls: prev.stalls,
          categories: prev.categories,
          pickupSlots: prev.pickupSlots,
          menuItems: prev.menuItems,
          announcements: prev.announcements,
          settings: prev.settings,
          campusContext: prev.campusContext,
        }));
      } else {
        setError(extractError(err).message);
      }
    }
  }, [loadPublic, loadWorkspace]);

  const scheduleRefresh = useCallback(
    (delayMs = 200) => {
      if (refreshTimerRef.current !== null) return;
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshWorkspace();
      }, delayMs);
    },
    [refreshWorkspace],
  );

  // Boot: load public overview & subscribe to Firebase Auth state
  useEffect(() => {
    let active = true;
    const initPublic = loadPublic().catch((err) => {
      if (active) setError(extractError(err).message);
    });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      try {
        if (fbUser && !getInMemorySessionToken()) {
          const idToken = await fbUser.getIdToken();
          await authService.syncFirebaseToken(idToken);
          if (!active) return;
          await loadWorkspace();
          void realtimeService.authenticate();
        } else if (!fbUser && !getInMemorySessionToken()) {
          isAuthenticatedRef.current = false;
          await initPublic;
        }
      } catch (err) {
        console.error('Auth sync failed:', err);
        if (active) setError(extractError(err).message);
      } finally {
        if (active) {
          setAuthReady(true);
          setIsLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadPublic, loadWorkspace]);

  // Realtime WebSocket subscription
  useEffect(() => {
    realtimeService.resume();
    const unsubEvent = realtimeService.subscribe((evt) => {
      if (evt.type === 'order:created' && typeof evt.payload?.orderId === 'string') {
        const orderId = evt.payload.orderId;
        setRecentOrderIds((prev) => (prev.includes(orderId) ? prev : [orderId, ...prev.slice(0, 10)]));
        window.setTimeout(() => {
          setRecentOrderIds((prev) => prev.filter((id) => id !== orderId));
        }, 4500);
      }
      if (
        evt.type === 'menu:updated' &&
        !isAuthenticatedRef.current
      ) {
        scheduleRefresh(250);
        return;
      }
      scheduleRefresh(200);
    });

    const unsubReconnect = realtimeService.onReconnect(() => {
      void refreshWorkspace();
    });

    return () => {
      unsubEvent();
      unsubReconnect();
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, [refreshWorkspace, scheduleRefresh]);

  const activeStudent = useMemo(() => {
    if (!state.session.isAuthenticated || state.session.role !== 'student') return null;
    return state.students.find((s) => s.id === state.session.userId) ?? state.students[0] ?? null;
  }, [state.session.isAuthenticated, state.session.role, state.session.userId, state.students]);

  const activeActorLabel = useMemo(() => {
    if (!state.session.isAuthenticated) return 'Guest';
    if (state.session.role === 'admin') return state.admin.name;
    if (state.session.role === 'staff') {
      return state.staff.find((s) => s.id === state.session.userId)?.name ?? 'Staff';
    }
    return activeStudent?.name ?? 'Student';
  }, [
    activeStudent?.name,
    state.admin.name,
    state.session.isAuthenticated,
    state.session.role,
    state.session.userId,
    state.staff,
  ]);

  const cartItemCount = useMemo(
    () => state.cart.reduce((sum, item) => sum + item.quantity, 0),
    [state.cart],
  );

  const getUnreadNotificationCount = useCallback(
    (role: UserRole) =>
      state.notifications.filter(
        (n) =>
          !n.isRead &&
          (n.targetRole === 'all' || n.targetRole === role) &&
          (!n.userId || (role === 'student' && n.userId === activeStudent?.id)),
      ).length,
    [activeStudent?.id, state.notifications],
  );

  const isLunchCheckInValid = useCallback(
    (student: Student | null) => {
      if (!student?.idCard.lastCheckInAt) return false;
      const elapsed = Date.now() - new Date(student.idCard.lastCheckInAt).getTime();
      return elapsed <= (state.settings.lunchCheckInWindowHours || 3) * 3_600_000;
    },
    [state.settings.lunchCheckInWindowHours],
  );

  const getNextAllowedStatuses = useCallback(
    (order: Order): OrderStatus[] => {
      const staffMember = state.staff.find((s) => s.id === state.session.userId);
      const canSkipPrep =
        state.session.role === 'admin' || Boolean(staffMember?.permissions.includes('MENU_EDIT'));
      const allRestock = order.items.length > 0 && order.items.every((i) => i.isRestockEligible);

      switch (order.status) {
        case 'received':
          return ['accepted'];
        case 'accepted':
          return allRestock && canSkipPrep ? ['preparing', 'ready'] : ['preparing'];
        case 'preparing':
          return ['ready'];
        case 'ready':
          return ['collected'];
        default:
          return [];
      }
    },
    [state.session.role, state.session.userId, state.staff],
  );

  // --- Auth actions ---
  const loginWithGoogle = useCallback(async (): Promise<ActionResult<{ role: UserRole }>> => {
    try {
      setSessionToken(null);
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();
      await authService.syncFirebaseToken(idToken);
      const snap = await loadWorkspace();
      void realtimeService.authenticate();
      notify(`Signed in as ${cred.user.displayName || cred.user.email}.`, 'success');
      return { ok: true, message: 'Signed in with Google.', data: { role: snap.session.role } };
    } catch (err) {
      const { message, code } = extractError(err);
      notify(message, 'error');
      return { ok: false, message, code };
    }
  }, [loadWorkspace, notify]);

  const loginDemo = useCallback(
    async (email: string, password: string): Promise<ActionResult<{ role: UserRole }>> => {
      try {
        if (auth.currentUser) await logOutFirebase();
        const res = await authService.login(email, password);
        await loadWorkspace();
        void realtimeService.authenticate();
        notify(`Welcome back, ${res.user.name}.`, 'success');
        return { ok: true, message: 'Signed in.', data: { role: res.user.role } };
      } catch (err) {
        const { message, code } = extractError(err);
        return { ok: false, message, code };
      }
    },
    [loadWorkspace, notify],
  );

  const loginAsRole = useCallback(
    async (role: UserRole, userId?: string): Promise<ActionResult<{ role: UserRole }>> => {
      try {
        if (auth.currentUser) await logOutFirebase();
        const res = await authService.startDemoSession({ role, profileId: userId });
        setState((prev) => ({ ...prev, cart: [] }));
        await loadWorkspace();
        void realtimeService.authenticate();
        notify(`Entered sandbox as ${res.user.name} (${res.user.role}).`, 'info');
        return { ok: true, message: 'Demo session started.', data: { role: res.user.role } };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [loadWorkspace, notify],
  );

  const registerStudent = useCallback(
    async (input: {
      name: string;
      email: string;
      rollNumber: string;
      department: string;
      password: string;
      pin: string;
    }): Promise<ActionResult<{ role: UserRole }>> => {
      try {
        if (auth.currentUser) await logOutFirebase();
        const res = await authService.registerStudent(input);
        setState((prev) => ({ ...prev, cart: [] }));
        await loadWorkspace();
        void realtimeService.authenticate();
        notify(`Account created for ${res.user.name}.`, 'success');
        return { ok: true, message: 'Registration complete.', data: { role: res.user.role } };
      } catch (err) {
        const { message, code } = extractError(err);
        return { ok: false, message, code };
      }
    },
    [loadWorkspace, notify],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // Ignore network errors on sign-out
    }
    if (auth.currentUser) {
      try {
        await logOutFirebase();
      } catch {
        // Ignore Firebase sign-out error
      }
    }
    setSessionToken(null);
    isAuthenticatedRef.current = false;
    setQueuePositions({});
    setCartDrawerOpen(false);
    setState((prev) => ({
      ...createEmptyState(),
      canteen: prev.canteen,
      stalls: prev.stalls,
      categories: prev.categories,
      pickupSlots: prev.pickupSlots,
      menuItems: prev.menuItems,
      announcements: prev.announcements,
      feedback: prev.feedback,
      settings: prev.settings,
      campusContext: prev.campusContext,
    }));
    void realtimeService.authenticate();
    void loadPublic().catch(() => undefined);
    notify('You have been signed out.', 'info');
  }, [loadPublic, notify]);

  const updateStudentProfile = useCallback(
    async (input: {
      name: string;
      department: string;
      dietaryPreferences: DietaryTag[];
      preferences: StudentPreferences;
    }): Promise<ActionResult> => {
      try {
        const res = await profileService.updateProfile(input);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- UI context ---
  const setCampusContext = useCallback((patch: Partial<CampusContext>) => {
    setState((prev) => ({ ...prev, campusContext: { ...prev.campusContext, ...patch } }));
  }, []);

  const setSelectedSlotId = useCallback((slotId: string) => {
    setState((prev) => ({ ...prev, selectedSlotId: slotId }));
  }, []);

  // --- ID Card ---
  const tapInCard = useCallback(
    async (pin: string): Promise<ActionResult> => {
      try {
        const res = await cardService.tapIn(pin);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        await refreshWorkspace();
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const freezeCard = useCallback(async (): Promise<ActionResult> => {
    try {
      const res = await cardService.freeze();
      await refreshWorkspace();
      notify(res.message, 'warning');
      return { ok: true, message: res.message };
    } catch (err) {
      const { message, code } = extractError(err);
      notify(message, 'error');
      return { ok: false, message, code };
    }
  }, [notify, refreshWorkspace]);

  const unfreezeCard = useCallback(
    async (pin: string): Promise<ActionResult> => {
      try {
        const res = await cardService.unfreeze(pin);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        await refreshWorkspace();
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const setCardPin = useCallback(
    async (newPin: string, currentPin?: string): Promise<ActionResult> => {
      try {
        const res = await cardService.setPin(newPin, currentPin);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Cart (synchronous client-side state; server verifies on checkout) ---
  const addToCart = useCallback(
    (foodItemId: string, quantity = 1, notes = ''): ActionResult => {
      const item = state.menuItems.find((m) => m.id === foodItemId);
      if (!item || item.isArchived || !item.manualAvailable || item.stockCount <= 0) {
        notify('This item is currently unavailable.', 'error');
        return { ok: false, message: 'Item unavailable.' };
      }
      setState((prev) => {
        const existing = prev.cart.find((c) => c.foodItemId === foodItemId);
        const nextQty = Math.min(20, item.stockCount, (existing?.quantity ?? 0) + quantity);
        if (existing) {
          return {
            ...prev,
            cart: prev.cart.map((c) =>
              c.foodItemId === foodItemId ? { ...c, quantity: nextQty, notes: notes || c.notes } : c,
            ),
          };
        }
        return { ...prev, cart: [...prev.cart, { foodItemId, quantity: nextQty, notes }] };
      });
      notify(`Added ${item.name} to cart.`, 'success');
      return { ok: true, message: `Added ${item.name}.` };
    },
    [notify, state.menuItems],
  );

  const updateCartQty = useCallback((foodItemId: string, quantity: number) => {
    setState((prev) => {
      if (quantity <= 0) {
        return { ...prev, cart: prev.cart.filter((c) => c.foodItemId !== foodItemId) };
      }
      const item = prev.menuItems.find((m) => m.id === foodItemId);
      const max = item ? Math.min(20, item.stockCount) : 20;
      return {
        ...prev,
        cart: prev.cart.map((c) =>
          c.foodItemId === foodItemId ? { ...c, quantity: Math.min(max, quantity) } : c,
        ),
      };
    });
  }, []);

  const updateCartNote = useCallback((foodItemId: string, notes: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.map((c) => (c.foodItemId === foodItemId ? { ...c, notes } : c)),
    }));
  }, []);

  const removeFromCart = useCallback((foodItemId: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter((c) => c.foodItemId !== foodItemId),
    }));
  }, []);

  const clearCart = useCallback(() => {
    setState((prev) => ({ ...prev, cart: [] }));
  }, []);

  const reorderFromOrder = useCallback(
    (orderId: string): ActionResult => {
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, message: 'Order not found.' };
      const availableLines: CartItem[] = [];
      let skipped = 0;
      for (const line of order.items) {
        const item = state.menuItems.find((m) => m.id === line.foodItemId);
        if (item && !item.isArchived && item.manualAvailable && item.stockCount > 0) {
          availableLines.push({
            foodItemId: item.id,
            quantity: Math.min(line.quantity, item.stockCount),
            notes: line.notes ?? '',
          });
        } else {
          skipped += 1;
        }
      }
      if (availableLines.length === 0) {
        notify('None of the items from that order are currently available.', 'warning');
        return { ok: false, message: 'No items currently available.' };
      }
      setState((prev) => ({ ...prev, cart: availableLines }));
      const msg =
        skipped > 0
          ? `Added ${availableLines.length} item(s) to cart (${skipped} unavailable).`
          : `Added ${availableLines.length} item(s) to cart.`;
      notify(msg, 'success');
      return { ok: true, message: msg };
    },
    [notify, state.menuItems, state.orders],
  );

  // --- Orders ---
  const placeOrder = useCallback(
    async (input: {
      paymentMethod: 'wallet' | 'upi_demo' | 'cash_counter';
      pickupSlotId: string;
      idempotencyKey?: string;
    }): Promise<ActionResult<{ order: Order }>> => {
      if (state.cart.length === 0) {
        return { ok: false, message: 'Your cart is empty.' };
      }
      try {
        const res = await orderService.placeOrder({
          paymentMethod: input.paymentMethod,
          pickupSlotId: input.pickupSlotId,
          items: state.cart.map((c) => ({
            foodItemId: c.foodItemId,
            quantity: c.quantity,
            notes: c.notes || undefined,
          })),
          idempotencyKey: input.idempotencyKey || createIdempotencyKey('ord'),
        });
        setState((prev) => ({ ...prev, cart: [] }));
        await refreshWorkspace();
        notify(`Order ${res.order.token} placed successfully!`, 'success');
        return { ok: true, message: `Order ${res.order.token} placed.`, data: { order: res.order } };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace, state.cart],
  );

  const placeWalkInOrder = useCallback(
    async (input: {
      customerName: string;
      studentId?: string | null;
      items: Array<{ foodItemId: string; quantity: number; notes?: string }>;
      paymentMethod: 'cash_counter' | 'card_counter' | 'wallet';
      pickupSlotId?: string;
    }): Promise<ActionResult<{ order: Order }>> => {
      try {
        const res = await orderService.placeWalkInOrder({
          ...input,
          idempotencyKey: createIdempotencyKey('walkin'),
        });
        await refreshWorkspace();
        notify(`Walk-in token ${res.order.token} issued.`, 'success');
        return { ok: true, message: `Token ${res.order.token} created.`, data: { order: res.order } };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const advanceOrderStatus = useCallback(
    async (orderId: string, nextStatus: OrderStatus): Promise<ActionResult> => {
      try {
        const res = await orderService.advanceStatus(orderId, nextStatus);
        await refreshWorkspace();
        notify(`${res.order.token} marked ${nextStatus}.`, 'success');
        return { ok: true, message: `${res.order.token} updated.` };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const cancelOrder = useCallback(
    async (orderId: string, reasonCode: string, note?: string): Promise<ActionResult> => {
      try {
        const res = await orderService.cancelOrder(orderId, reasonCode, note);
        await refreshWorkspace();
        notify(res.message, 'info');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const expireReadyOrder = useCallback(
    async (orderId: string, forceDemo: boolean): Promise<ActionResult> => {
      try {
        const res = await orderService.expireOrder(orderId, forceDemo);
        await refreshWorkspace();
        notify(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const verifyAndCollectToken = useCallback(
    async (
      tokenInput: string,
      recordCashIfPending = false,
    ): Promise<ActionResult<VerifyTokenResult>> => {
      try {
        const res = await orderService.verifyToken(tokenInput, recordCashIfPending);
        if (res.state === 'collected') {
          await refreshWorkspace();
          notify(res.message, 'success');
          return { ok: true, message: res.message, data: res };
        }
        notify(res.message, res.state === 'invalid' ? 'error' : 'warning');
        return { ok: false, message: res.message, data: res };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Wallet & payments ---
  const topUpWallet = useCallback(
    async (amount: number): Promise<ActionResult> => {
      try {
        const res = await walletService.topUp(amount);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const adjustWallet = useCallback(
    async (studentId: string, delta: number, reason: string): Promise<ActionResult> => {
      try {
        const res = await walletService.adjust(studentId, delta, reason);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const recordCounterPayment = useCallback(
    async (paymentId: string, method?: 'cash_counter' | 'card_counter'): Promise<ActionResult> => {
      try {
        const res = await walletService.recordCounterPayment(paymentId, method);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Menu ---
  const toggleItemAvailability = useCallback(
    async (itemId: string): Promise<ActionResult> => {
      try {
        const res = await menuService.toggleAvailability(itemId);
        await refreshWorkspace();
        notify(res.message, 'info');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const saveMenuItem = useCallback(
    async (input: {
      id?: string;
      name: string;
      tamilName: string;
      description: string;
      stallId: string;
      categoryId: string;
      imageUrl: string;
      prepMinutes: number;
      isRestockEligible: boolean;
      requiresLunchCheckIn: boolean;
      dietaryTags: DietaryTag[];
      allergens: Allergen[];
      price?: number;
      stockCount?: number;
    }): Promise<ActionResult> => {
      try {
        const res = await menuService.saveMenuItem(input);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const updateMenuItemPrice = useCallback(
    async (itemId: string, newPrice: number): Promise<ActionResult> => {
      try {
        const res = await menuService.updatePrice(itemId, newPrice);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const updateMenuItemStock = useCallback(
    async (
      itemId: string,
      deltaOrAbsolute: number,
      mode: 'add' | 'set',
      reason: string,
    ): Promise<ActionResult> => {
      try {
        const res = await menuService.updateStock(itemId, deltaOrAbsolute, mode, reason);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const archiveMenuItem = useCallback(
    async (itemId: string): Promise<ActionResult> => {
      try {
        const res = await menuService.archiveItem(itemId);
        await refreshWorkspace();
        notify(res.message, 'info');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Stalls & slots ---
  const saveStall = useCallback(
    async (
      stall: Omit<Stall, 'id' | 'canteenId' | 'popularityScore' | 'historicalDemandIndex'> & {
        id?: string;
      },
    ): Promise<ActionResult> => {
      try {
        const res = await adminService.saveStall(stall);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const toggleStallActive = useCallback(
    async (stallId: string) => {
      try {
        await adminService.toggleStall(stallId);
        await refreshWorkspace();
      } catch (err) {
        notify(extractError(err).message, 'error');
      }
    },
    [notify, refreshWorkspace],
  );

  const savePickupSlot = useCallback(
    async (
      slot: Omit<PickupSlot, 'id' | 'canteenId' | 'portionsBooked'> & { id?: string },
    ): Promise<ActionResult> => {
      try {
        const res = await adminService.savePickupSlot(slot);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const toggleSlotActive = useCallback(
    async (slotId: string) => {
      try {
        await adminService.toggleSlot(slotId);
        await refreshWorkspace();
      } catch (err) {
        notify(extractError(err).message, 'error');
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Inventory & wastage ---
  const addIngredient = useCallback(
    async (input: {
      name: string;
      unit: string;
      currentStock: number;
      minThreshold: number;
      supplier: string;
    }): Promise<ActionResult> => {
      try {
        const res = await staffService.addIngredient(input);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const adjustIngredientStock = useCallback(
    async (
      ingredientId: string,
      delta: number,
      reason: string,
      type: 'delivery' | 'adjustment',
    ): Promise<ActionResult> => {
      try {
        const res = await staffService.adjustIngredient(ingredientId, delta, reason, type);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const recordWastage = useCallback(
    async (foodItemId: string, portions: number, reason: string): Promise<ActionResult> => {
      try {
        const res = await staffService.recordWastage(foodItemId, portions, reason);
        await refreshWorkspace();
        notify(res.message, 'warning');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Users & permissions ---
  const toggleUserStatus = useCallback(
    async (_role: 'student' | 'staff', userId: string): Promise<ActionResult> => {
      try {
        const res = await adminService.toggleUserStatus(userId);
        await refreshWorkspace();
        notify(res.message, 'info');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const addStaffMember = useCallback(
    async (input: {
      name: string;
      email: string;
      assignedStallIds: string[];
      password?: string;
    }): Promise<ActionResult> => {
      try {
        const res = await adminService.addStaffMember(input);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const assignStaffStall = useCallback(
    async (staffId: string, stallId: string) => {
      try {
        await adminService.assignStaffStall(staffId, stallId);
        await refreshWorkspace();
      } catch (err) {
        notify(extractError(err).message, 'error');
      }
    },
    [notify, refreshWorkspace],
  );

  const toggleStaffPermission = useCallback(
    async (staffId: string, code: PermissionCode): Promise<ActionResult> => {
      try {
        const res = await adminService.toggleStaffPermission(staffId, code);
        await refreshWorkspace();
        notify(res.message, 'info');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code: errCode } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code: errCode };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Complaints, feedback, notifications, announcements ---
  const submitComplaint = useCallback(
    async (input: {
      category: ComplaintCategory;
      description: string;
      orderId?: string;
      stallId?: string;
    }): Promise<ActionResult> => {
      try {
        const res = await notificationService.submitComplaint(input);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const updateComplaint = useCallback(
    async (
      complaintId: string,
      patch: {
        status: ComplaintStatus;
        priority: ComplaintPriority;
        resolution?: string;
        internalNote?: string;
        assigneeName?: string;
      },
    ): Promise<ActionResult> => {
      try {
        const res = await notificationService.updateComplaint(complaintId, patch);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const submitFeedback = useCallback(
    async (input: {
      orderId: string;
      rating: 1 | 2 | 3 | 4 | 5;
      comment: string;
    }): Promise<ActionResult> => {
      try {
        const res = await notificationService.submitFeedback(input);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  const markNotificationRead = useCallback(async (notificationId: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notificationId ? { ...n, isRead: true } : n,
      ),
    }));
    try {
      await notificationService.markRead(notificationId);
    } catch {
      // Non-critical
    }
  }, []);

  const markAllNotificationsRead = useCallback(async (_role: UserRole) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
    }));
    try {
      await notificationService.markAllRead();
    } catch {
      // Non-critical
    }
  }, []);

  const publishAnnouncement = useCallback(
    async (input: {
      title: string;
      message: string;
      audience: 'all' | 'students' | 'staff';
    }): Promise<ActionResult> => {
      try {
        const res = await notificationService.publishAnnouncement(input);
        await refreshWorkspace();
        notify(res.message, 'success');
        return { ok: true, message: res.message };
      } catch (err) {
        const { message, code } = extractError(err);
        notify(message, 'error');
        return { ok: false, message, code };
      }
    },
    [notify, refreshWorkspace],
  );

  // --- Settings ---
  const updateSettings = useCallback(
    async (patch: Partial<SystemSettings>) => {
      try {
        const res = await adminService.updateSettings(patch);
        await refreshWorkspace();
        notify(res.message, 'success');
      } catch (err) {
        notify(extractError(err).message, 'error');
      }
    },
    [notify, refreshWorkspace],
  );

  const resetDemoData = useCallback(async () => {
    try {
      const res = await adminService.resetDemoData();
      await logout();
      notify(res.message, 'info');
    } catch (err) {
      notify(extractError(err).message, 'error');
    }
  }, [logout, notify]);

  const value = useMemo<AppStateContextValue>(
    () => ({
      ...state,
      isLoading,
      authReady,
      error,
      publicStats,
      allowDemoAuth,
      sandboxAccounts,
      queuePositions,
      recentOrderIds,
      cartDrawerOpen,
      setCartDrawerOpen,
      refreshWorkspace,
      toasts,
      dismissToast,
      notify,
      activeStudent,
      activeActorLabel,
      cartItemCount,
      getUnreadNotificationCount,
      isLunchCheckInValid,
      getNextAllowedStatuses,
      loginWithGoogle,
      loginDemo,
      loginAsRole,
      registerStudent,
      logout,
      updateStudentProfile,
      setCampusContext,
      setSelectedSlotId,
      tapInCard,
      freezeCard,
      unfreezeCard,
      setCardPin,
      addToCart,
      updateCartQty,
      updateCartNote,
      removeFromCart,
      clearCart,
      reorderFromOrder,
      placeOrder,
      placeWalkInOrder,
      advanceOrderStatus,
      cancelOrder,
      expireReadyOrder,
      verifyAndCollectToken,
      topUpWallet,
      adjustWallet,
      recordCounterPayment,
      toggleItemAvailability,
      saveMenuItem,
      updateMenuItemPrice,
      updateMenuItemStock,
      archiveMenuItem,
      saveStall,
      toggleStallActive,
      savePickupSlot,
      toggleSlotActive,
      addIngredient,
      adjustIngredientStock,
      recordWastage,
      toggleUserStatus,
      addStaffMember,
      assignStaffStall,
      toggleStaffPermission,
      submitComplaint,
      updateComplaint,
      submitFeedback,
      markNotificationRead,
      markAllNotificationsRead,
      publishAnnouncement,
      updateSettings,
      resetDemoData,
    }),
    [
      state,
      isLoading,
      authReady,
      error,
      publicStats,
      allowDemoAuth,
      sandboxAccounts,
      queuePositions,
      recentOrderIds,
      cartDrawerOpen,
      refreshWorkspace,
      toasts,
      dismissToast,
      notify,
      activeStudent,
      activeActorLabel,
      cartItemCount,
      getUnreadNotificationCount,
      isLunchCheckInValid,
      getNextAllowedStatuses,
      loginWithGoogle,
      loginDemo,
      loginAsRole,
      registerStudent,
      logout,
      updateStudentProfile,
      setCampusContext,
      setSelectedSlotId,
      tapInCard,
      freezeCard,
      unfreezeCard,
      setCardPin,
      addToCart,
      updateCartQty,
      updateCartNote,
      removeFromCart,
      clearCart,
      reorderFromOrder,
      placeOrder,
      placeWalkInOrder,
      advanceOrderStatus,
      cancelOrder,
      expireReadyOrder,
      verifyAndCollectToken,
      topUpWallet,
      adjustWallet,
      recordCounterPayment,
      toggleItemAvailability,
      saveMenuItem,
      updateMenuItemPrice,
      updateMenuItemStock,
      archiveMenuItem,
      saveStall,
      toggleStallActive,
      savePickupSlot,
      toggleSlotActive,
      addIngredient,
      adjustIngredientStock,
      recordWastage,
      toggleUserStatus,
      addStaffMember,
      assignStaffStall,
      toggleStaffPermission,
      submitComplaint,
      updateComplaint,
      submitFeedback,
      markNotificationRead,
      markAllNotificationsRead,
      publishAnnouncement,
      updateSettings,
      resetDemoData,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider');
  return ctx;
}
