# Namma Canteen — REST API & Realtime Reference

Base URL: same origin in AI Studio (configurable via `VITE_API_BASE_URL` for Track A).
All protected routes accept `Authorization: Bearer <token>` where `<token>` is either a Firebase ID token (JWT verified via `firebase-admin`) or an opaque session token (SHA-256 hashed and checked against `sessions`).

## Health

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Lightweight liveness check (`{ status: "ok", service: "namma-canteen" }`, no DB probe) |

## Authentication (`/api/v1/auth`)

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/firebase` | Firebase Bearer JWT | Verifies Google/Firebase ID token and upserts `profiles` (plus `wallets` & `id_cards` for new students; grants `admin` to configured owner email) |
| `POST` | `/api/v1/auth/register` | Public | Registers a `student` (role enforced server-side) with scrypt password and 4–6 digit card PIN; provisions wallet, ID card, and `card_pins` |
| `POST` | `/api/v1/auth/login` | Public | Verifies email/password with scrypt + `timingSafeEqual`; issues 24h opaque session token |
| `POST` | `/api/v1/auth/demo-session` | Public (gated) | Issues session for a seeded `is_sandbox_demo = true` account by `profileId` or `role`. Requires `system_settings.demoMode === true` and `ALLOW_DEMO_AUTH !== 'false'` |
| `POST` | `/api/v1/auth/logout` | Optional Bearer | Revokes opaque server session |
| `GET` | `/api/v1/auth/me` | Auth | Returns active user identity, role, and permission codes |

## Public Catalog & Workspace

| Method | Path | Auth / Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/public/overview` | Public | Landing catalog, canteen/stalls/slots, live aggregate counts, `demoMode`, `allowDemoAuth`, and `sandboxAccounts` (when demo auth enabled) |
| `GET` | `/api/v1/menu` | Public | Active `menuItems`, `stalls`, `categories`, `pickupSlots`, and `settings` |
| `GET` | `/api/v1/workspace` | Auth | Role-scoped workspace snapshot (strictly isolated to own orders/wallet/card/payments/complaints/feedback for students) plus server-computed `queuePositions` |
| `PATCH` | `/api/v1/profile` | `student` | Updates own display name, department, dietary preferences, and notification/spice defaults |

## Orders & Token Verification (`/api/v1/orders`)

| Method | Path | Auth / Permission | Description |
|---|---|---|---|
| `GET` | `/api/v1/orders` | Auth | Student's own orders (up to 100) or all canteen orders for staff/admin (up to 200) |
| `GET` | `/api/v1/orders/:id` | Auth | Single hydrated order (403 if student requests another student's order) |
| `POST` | `/api/v1/orders` | `student` | Atomic checkout supporting `Idempotency-Key` header/body. Enforces canteen open, BR-03 max 3 active orders, sorted `FOR UPDATE` locks, BR-13 server-side pricing, BR-22 lunch tap-in window, frozen card guard, wallet debit + ledger, slot capacity, atomic daily token `NC-001..999`, HMAC `qrSignature`, and stock deduction |
| `POST` | `/api/v1/orders/walk-in` | `ORDER_ON_BEHALF` | Staff counter/help-desk order (exempt from lunch tap-in; auto-accepted; supports `cash_counter`, `card_counter`, `wallet`) |
| `PATCH` | `/api/v1/orders/:id/status` | `ORDER_STATUS` | Validated status transition (`received -> accepted -> preparing -> ready -> collected`). Supports FR-H11/BR-25 `accepted -> ready` shortcut for all-restock-eligible snacks when caller also has `MENU_EDIT` (keeps `prepStarted = false`) |
| `POST` | `/api/v1/orders/:id/cancel` | `student` (owner) or `ORDER_CANCEL` | Students may cancel before prep (`received`/`accepted`, BR-04); staff may cancel with reason code. Releases slot, refunds paid wallet atomically, restores stock if `!prepStarted` else logs wastage |
| `POST` | `/api/v1/orders/:id/expire` | `ORDER_STATUS` | Expires a `ready` order after `gracePeriodMinutes` (or immediately with `forceDemo: true` when `demoMode === true`). Credits 80% wallet refund (idempotency key `expiry_refund_<id>`, 20% retained), restocks unprepped sealed snacks, logs wastage for cooked items |
| `POST` | `/api/v1/orders/verify-token` | `ORDER_STATUS` | Alias of `/api/v1/tokens/verify`. Accepts plain token, `TOKEN|SIGNATURE`, or JSON `{ token, sig }`. Returns `state`: `collected`, `already_used`, `not_ready`, `inactive`, or `invalid` |
| `POST` | `/api/v1/tokens/verify` | `ORDER_STATUS` | Track A canonical token verification endpoint |

## Wallet, Payments & Campus ID Card

| Method | Path | Auth / Permission | Description |
|---|---|---|---|
| `POST` | `/api/v1/wallet/top-up` | `student` (`demoMode`) | Track B demo wallet credit with `Idempotency-Key` and BR-15 `maxBalance` cap |
| `POST` | `/api/v1/wallet/adjust` | `admin` | Audited manual wallet credit/debit (`delta !== 0`, mandatory `reason`, non-negative floor) |
| `POST` | `/api/v1/payments/:id/record` | `CASH_RECORD` | Marks pending counter `cash_counter`/`card_counter` payment as `paid` |
| `POST` | `/api/v1/card/tap-in` | `student` | Verifies 4–6 digit PIN (scrypt + 5-attempt/10-min rolling lockout committed before throwing), updates `last_check_in_at`, inserts `card_check_ins` |
| `POST` | `/api/v1/card/freeze` | `student` | Immediately freezes campus ID card without PIN (blocks wallet checkout and tap-in) |
| `POST` | `/api/v1/card/unfreeze` | `student` | Unfreezes card after verifying valid PIN (subject to lockout) |
| `POST` | `/api/v1/card/pin` | `student` | Sets initial 4–6 digit PIN or updates existing PIN (requires `currentPin` when changing) |
| `GET` | `/api/v1/card/check-ins` | `student` | Returns last 30 check-in timestamps for the authenticated student |

## Menu, Stalls, Slots & Inventory

| Method | Path | Auth / Permission | Description |
|---|---|---|---|
| `POST` | `/api/v1/menu` | `MENU_EDIT` | Creates or updates a menu item. Changing `price` on an existing item requires `PRICE_EDIT` and writes `price_history` |
| `PATCH` | `/api/v1/menu/:id/availability` | `AVAILABILITY_TOGGLE` | Toggles `manual_available` |
| `PATCH` | `/api/v1/menu/:id/price` | `PRICE_EDIT` | Updates unit price and records `price_history` (existing orders retain locked snapshot prices) |
| `PATCH` | `/api/v1/menu/:id/stock` | `STOCK_EDIT` | `set` or `add` portion count and logs `stock_transactions` |
| `PATCH` | `/api/v1/menu/:id/archive` | `MENU_EDIT` | Soft-archives menu item while preserving historical order records |
| `POST` | `/api/v1/stalls` | `admin` | Create or update stall |
| `PATCH` | `/api/v1/stalls/:id/toggle` | `admin` | Toggle stall active state |
| `POST` | `/api/v1/slots` | `admin` | Create or update pickup slot |
| `PATCH` | `/api/v1/slots/:id/toggle` | `admin` | Toggle pickup slot active state |
| `POST` | `/api/v1/ingredients` | `STOCK_EDIT` | Add raw ingredient record |
| `PATCH` | `/api/v1/ingredients/:id/adjust` | `STOCK_EDIT` | Adjust ingredient stock (`delivery` or `adjustment`) |
| `POST` | `/api/v1/wastage` | `STOCK_EDIT` | Log food wastage, deduct menu item stock, and record audit entry |

## Support, Notifications & Admin

| Method | Path | Auth / Permission | Description |
|---|---|---|---|
| `POST` | `/api/v1/complaints` | `student` | Submit complaint ticket (optionally linked to own order) |
| `PATCH` | `/api/v1/complaints/:id` | `admin` or `COMPLAINT_HANDLE` | Update status, priority, assignee, resolution, or internal note |
| `POST` | `/api/v1/feedback` | `student` | Rate a `collected` order once (1–5 stars, BR-11) |
| `PATCH` | `/api/v1/notifications/:id/read` | Auth | Mark a scoped notification as read |
| `POST` | `/api/v1/notifications/read-all` | Auth | Mark all scoped notifications as read |
| `POST` | `/api/v1/announcements` | `admin` | Publish broadcast notice (`all`, `students`, `staff`) |
| `GET` | `/api/v1/admin/dashboard` | `REPORT_VIEW` | Live SQL aggregations for today's orders, revenue by method, active queue, and stock health |
| `PATCH` | `/api/v1/admin/users/status` | `USER_MANAGE` | Toggle student/staff account between `active` and `suspended` |
| `POST` | `/api/v1/admin/staff` | `USER_MANAGE` | Create a staff profile with default operational permissions |
| `POST` | `/api/v1/admin/staff/:id/stall` | `USER_MANAGE` | Toggle stall assignment for a staff member |
| `POST` | `/api/v1/admin/staff/:id/permission` | `USER_MANAGE` | Grant or revoke a granular permission code |
| `PATCH` | `/api/v1/admin/settings` | `SETTINGS_EDIT` | Update `system_settings` (`demoMode`, closure notice, tax rate, wallet cap, grace period, thresholds) |
| `POST` | `/api/v1/admin/reset-demo` | `admin` (`demoMode`) | Re-seeds sandbox data while preserving Firebase-linked profiles and `audit_logs` |
| `GET` | `/api/v1/admin/audit-logs` | `AUDIT_VIEW` | Returns latest 250 append-only audit log entries |

## Error Codes (Blueprint Section 25)

All errors return `{ code, message, details? }` with sanitized messages (no raw SQL or stack traces):

- `UNAUTHENTICATED` (401)
- `UNAUTHORIZED` (403)
- `INVALID_INPUT` (400 / 404 / 409)
- `ITEM_UNAVAILABLE` (404 / 409)
- `INSUFFICIENT_STOCK` (409)
- `INSUFFICIENT_WALLET_BALANCE` (409)
- `CARD_FROZEN` (403)
- `INVALID_PIN` (400 / 401)
- `PIN_LOCKED` (423)
- `CHECKIN_REQUIRED` (403)
- `TOKEN_LIMIT_REACHED` (409)
- `DUPLICATE_ORDER` (409)
- `ORDER_NOT_FOUND` (404)
- `INVALID_STATUS_TRANSITION` (409)
- `PAYMENT_FAILED` (402 / 409)
- `SLOT_UNAVAILABLE` (409)
- `DEMO_MODE_REQUIRED` (403)
- `INTERNAL_ERROR` (500)

## Realtime WebSocket (`/ws`)

- Client connects to `ws(s)://<host>/ws` and authenticates via JSON message (never query-string token):
  - `→ { "type": "auth", "token": "<bearer-token>" }`
  - `← { "type": "auth:ok", "role": "student" | "staff" | "admin" }` or `{ "type": "auth:guest" }`
- Server sends scoped events with UUID `eventId` and ISO timestamp `at`:
  - `order:created`, `order:updated`, `menu:updated`, `wallet:updated`, `card:updated`, `notification:created`, `state:refresh`
- 30-second server ping/pong heartbeat; client (`src/services/realtimeService.ts`) deduplicates `eventId`, reconnects with bounded exponential backoff (1s–15s), and triggers a debounced workspace refresh on reconnect.
