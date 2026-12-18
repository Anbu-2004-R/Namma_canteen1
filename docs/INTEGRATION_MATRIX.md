# Namma Canteen — Screen-to-Backend Integration Matrix

Every workspace screen communicates exclusively through `AppStateContext` (`src/state/AppStateContext.tsx`) and the decoupled `src/services/` modules.

## Public & Authentication

| Screen | Route | Primary Actions | API Endpoints | Primary Tables | Realtime Events |
|---|---|---|---|---|---|
| `WorkspaceOverviewPage` | `/` | Browse live summary, navigate to role workspaces | `GET /api/v1/public/overview` | `canteens`, `stalls`, `menu_items`, `orders` | `menu:updated` |
| `LoginPage` | `/login` | Google Sign-In, email/password login, gated sandbox demo login | `POST /auth/firebase`, `POST /auth/login`, `POST /auth/demo-session` | `profiles`, `sessions`, `audit_logs` | — |
| `RegisterPage` | `/register` | Create student account with 4–6 digit card PIN | `POST /auth/register` | `profiles`, `wallets`, `wallet_ledger`, `id_cards`, `card_pins` | — |

## Student Workspace

| Screen | Route | Auth | Key Actions | API Endpoints | Tables | Realtime Events |
|---|---|---|---|---|---|---|
| `StudentHomePage` | `/student` | Public | Featured dishes, live slots, active token banner (if signed in) | `GET /public/overview`, `GET /workspace` | `menu_items`, `stalls`, `pickup_slots`, `orders` | `menu:updated`, `order:updated` |
| `StudentMenuPage` | `/student/menu` | Public | Search/filter, dietary/allergen tags, add to cart & drawer | `GET /menu` | `menu_items`, `stalls`, `categories` | `menu:updated` |
| `QueueForecastPage` | `/student/queue-forecast` | Public | Slot utilization & crowd forecast | `GET /public/overview`, `GET /workspace` | `pickup_slots`, `stalls`, `orders` | `menu:updated`, `order:updated` |
| `StudentCartPage` / `CartDrawer` | `/student/cart` | Public | Adjust qty/notes, pick slot, proceed to checkout | Client cart state | — | — |
| `StudentCheckoutPage` | `/student/checkout` | `student` | Lunch tap-in check, payment selection (Demo Wallet, Demo UPI, Cash), atomic place order | `POST /card/tap-in`, `POST /orders` | `orders`, `order_items`, `token_counters`, `menu_items`, `pickup_slots`, `wallets`, `wallet_ledger`, `payments` | `order:created`, `menu:updated`, `wallet:updated` |
| `StudentOrdersPage` | `/student/orders` | `student` | Active queue cards, history, reorder | `GET /workspace`, `GET /orders` | `orders`, `order_items` | `order:created`, `order:updated` |
| `StudentOrderDetailPage` | `/student/orders/:orderId` | `student` | Live server `queuePositions`, signed `TokenQrPass`, timeline, cancel, rate collected meal | `GET /orders/:id`, `POST /orders/:id/cancel`, `POST /feedback` | `orders`, `order_status_history`, `feedback`, `wallet_ledger` | `order:updated`, `wallet:updated` |
| `StudentWalletPage` | `/student/wallet` | `student` | Balance & ledger, demo top-up, set/change PIN, tap-in, freeze/unfreeze card | `POST /wallet/top-up`, `POST /card/tap-in`, `POST /card/freeze`, `POST /card/unfreeze`, `POST /card/pin` | `wallets`, `wallet_ledger`, `id_cards`, `card_pins`, `card_check_ins` | `wallet:updated`, `card:updated` |
| `StudentSupportPage` | `/student/support` | `student` | Submit/view complaints & order ratings | `POST /complaints`, `POST /feedback` | `complaints`, `feedback` | `state:refresh` |
| `StudentProfilePage` | `/student/profile` | `student` | Edit preferences, sign out, gated sandbox switch | `PATCH /profile`, `POST /auth/logout`, `POST /auth/demo-session` | `profiles`, `sessions` | — |
| `NotificationsPage` | `/student/notifications` | `student` | Read/mark-all notifications | `PATCH /notifications/:id/read`, `POST /notifications/read-all` | `notifications` | `notification:created`, `order:updated` |

## Staff Workspace

| Screen | Route | Permission | Key Actions | API Endpoints | Tables | Realtime Events |
|---|---|---|---|---|---|---|
| `StaffDashboardPage` | `/staff` | `staff` | Shift KPIs, quick queue overview | `GET /workspace` | `orders`, `menu_items`, `payments` | `order:created`, `order:updated` |
| `StaffLiveQueuePage` | `/staff/queue` | `ORDER_STATUS` / `ORDER_CANCEL` | Accept, start prep, packaged snack shortcut (`accepted -> ready`), mark ready, cancel | `PATCH /orders/:id/status`, `POST /orders/:id/cancel` | `orders`, `order_status_history`, `wastage_records`, `stock_transactions` | `order:created`, `order:updated`, `menu:updated` |
| `StaffPreparationPage` | `/staff/preparation` | `ORDER_STATUS` | Kitchen batch view & status advancement | `PATCH /orders/:id/status` | `orders`, `order_items` | `order:created`, `order:updated` |
| `StaffQrVerificationPage` | `/staff/verify` | `ORDER_STATUS` | Scan/paste `TOKEN|SIGNATURE`, JSON, or plain token; handover & optional cash record | `POST /orders/verify-token` | `orders`, `payments`, `order_status_history` | `order:updated` |
| `StaffWalkInPage` | `/staff/walk-in` | `ORDER_ON_BEHALF` | Place counter/help-desk order (lunch tap-in exempt) | `POST /orders/walk-in` | `orders`, `order_items`, `payments`, `wallets`, `menu_items` | `order:created`, `menu:updated` |
| `StaffMissedPickupsPage` | `/staff/missed-pickups` | `ORDER_STATUS` | Expire overdue ready orders (or `forceDemo` when enabled); 80% refund + restock/wastage | `POST /orders/:id/expire` | `orders`, `wallet_ledger`, `menu_items`, `wastage_records` | `order:updated`, `menu:updated`, `wallet:updated` |
| `StaffPaymentsPage` | `/staff/payments` | `CASH_RECORD` | Record pending counter cash/card payments | `POST /payments/:id/record` | `payments`, `orders` | `order:updated` |
| `StaffInventoryPage` | `/staff/inventory` | `STOCK_EDIT` / `AVAILABILITY_TOGGLE` | Adjust menu stock, toggle sold out, manage ingredients, log wastage | `PATCH /menu/:id/stock`, `PATCH /menu/:id/availability`, `POST /ingredients`, `PATCH /ingredients/:id/adjust`, `POST /wastage` | `menu_items`, `ingredients`, `stock_transactions`, `wastage_records` | `menu:updated`, `state:refresh` |

## Admin Workspace

| Screen | Route | Permission | Key Actions | API Endpoints | Tables | Realtime Events |
|---|---|---|---|---|---|---|
| `AdminDashboardPage` | `/admin` | `admin` / `REPORT_VIEW` | Operational KPIs, payment & stall charts, recent audits | `GET /workspace`, `GET /admin/dashboard` | `orders`, `menu_items`, `profiles`, `audit_logs` | `order:created`, `order:updated` |
| `AdminMenuPage` | `/admin/menu` | `MENU_EDIT` / `PRICE_EDIT` / `STOCK_EDIT` | CRUD items, dedicated price & stock modals, archive | `POST /menu`, `PATCH /menu/:id/price`, `PATCH /menu/:id/stock`, `PATCH /menu/:id/availability`, `PATCH /menu/:id/archive` | `menu_items`, `price_history`, `stock_transactions` | `menu:updated` |
| `AdminPriceHistoryPage` | `/admin/price-history` | `admin` | Review versioned unit price changes | `GET /workspace` | `price_history` | `menu:updated` |
| `AdminStallsSlotsPage` | `/admin/canteens`, `/admin/slots` | `admin` | Manage stalls & timed pickup slots | `POST /stalls`, `PATCH /stalls/:id/toggle`, `POST /slots`, `PATCH /slots/:id/toggle` | `canteens`, `stalls`, `pickup_slots` | `menu:updated` |
| `AdminUsersPage` | `/admin/students`, `/admin/staff` | `USER_MANAGE` | Search/suspend accounts, manual wallet adjustment, add staff, assign stalls | `PATCH /admin/users/status`, `POST /wallet/adjust`, `POST /admin/staff`, `POST /admin/staff/:id/stall` | `profiles`, `wallets`, `wallet_ledger` | `state:refresh`, `wallet:updated` |
| `AdminPermissionsPage` | `/admin/permissions` | `USER_MANAGE` | Toggle granular staff permission codes | `POST /admin/staff/:id/permission` | `profiles`, `audit_logs` | `state:refresh` |
| `AdminOrdersPage` / `AdminPaymentsPage` / `AdminReconciliationPage` | `/admin/orders`, `/admin/payments`, `/admin/reconciliation` | `admin` | Inspect all orders, payment ledger, reconciliation totals | `GET /workspace` | `orders`, `payments`, `wallet_ledger` | `order:updated` |
| `AdminAnalyticsPage` / `AdminReportsPage` | `/admin/analytics`, `/admin/reports` | `admin` | Multi-filter Recharts dashboards & RFC-4180 CSV exports | `GET /workspace` | `orders`, `payments`, `wastage_records`, `feedback`, `complaints` | `order:updated` |
| `AdminComplaintsPage` / `AdminFeedbackPage` | `/admin/complaints`, `/admin/feedback` | `admin` / `COMPLAINT_HANDLE` | Triage complaints & review verified ratings | `PATCH /complaints/:id`, `GET /workspace` | `complaints`, `feedback` | `state:refresh` |
| `AdminNotificationsPage` | `/admin/notifications` | `admin` | Publish broadcast announcements & read alerts | `POST /announcements`, `PATCH /notifications/:id/read` | `announcements`, `notifications` | `notification:created` |
| `AdminAuditLogsPage` | `/admin/audit-logs` | `AUDIT_VIEW` | Inspect append-only audit trail | `GET /admin/audit-logs` | `audit_logs` | `state:refresh` |
| `AdminSettingsPage` | `/admin/settings` | `SETTINGS_EDIT` | Toggle Demo Mode, closure banner, thresholds, reset demo data | `PATCH /admin/settings`, `POST /admin/reset-demo` | `system_settings`, sandbox tables | `menu:updated`, `state:refresh` |
