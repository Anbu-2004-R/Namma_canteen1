# Namma Canteen — Database Schema (Track B)

The active AI Studio backend runs on **Cloud SQL for PostgreSQL** managed with **Drizzle ORM** (`src/db/schema.ts`, `src/db/drizzle.config.ts`). For Supabase portability, a matching PostgreSQL DDL and Row-Level Security (RLS) reference is included at `supabase/migrations/0001_track_b_reference.sql`.

## Design Guarantees

- **27 normalized tables** covering identity, sessions, wallets, campus ID cards, catalog, pickup slots, daily token counters, orders, payments, inventory, wastage, notifications, complaints, feedback, price history, settings, and append-only audit logs.
- **Exact money precision**: all currency columns (`wallets.balance`, `wallets.max_balance`, `wallet_ledger.amount`, `wallet_ledger.balance_after`, `menu_items.price`, `orders.subtotal`, `orders.tax_amount`, `orders.total`, `order_items.unit_price`, `payments.amount`, `wastage_records.estimated_cost`, `price_history.old_price`, `price_history.new_price`) use `NUMERIC(10..12, 2)`.
- **Atomic daily tokens**: `token_counters` uses composite primary key `(canteen_id, token_date)` incremented atomically via `INSERT ... ON CONFLICT DO UPDATE`, paired with a unique index `idx_orders_canteen_date_token` on `(canteen_id, token_date, token)`.
- **Idempotency**: `orders.idempotency_key` and `wallet_ledger.idempotency_key` are unique, preventing double checkouts, double top-ups, and duplicate expiry refunds (`expiry_refund_<orderId>`).
- **Isolated credentials**: `card_pins` stores only scrypt-hashed PINs in a dedicated table keyed by `card_id` (separate from `id_cards`). `profiles.password_hash` and `sessions.token_hash` (SHA-256) are never returned to clients.
- **Optimistic locking & row locks**: `wallets`, `menu_items`, and `orders` include integer `version` columns, and all transactional mutations lock rows with `SELECT ... FOR UPDATE` in deterministic sorted order to prevent deadlocks and overselling.
- **Append-only audit trail**: `audit_logs` records every privileged and security-relevant event (`USER_REGISTERED`, `USER_LOGIN`, `ORDER_CREATED`, `ORDER_STATUS_CHANGED`, `ORDER_CANCELLED`, `ORDER_EXPIRED`, `PIN_FAILED`, `CARD_LOCKED`, `WALLET_ADJUSTED`, `MENU_PRICE_UPDATED`, `PERMISSION_GRANTED`, etc.).

## Entity-Relationship Diagram

```mermaid
erDiagram
    canteens ||--o{ profiles : "canteen_id"
    canteens ||--o{ stalls : "canteen_id"
    canteens ||--o{ pickup_slots : "canteen_id"
    canteens ||--o{ token_counters : "canteen_id"
    canteens ||--o{ orders : "canteen_id"

    profiles ||--o{ sessions : "profile_id"
    profiles ||--o| wallets : "student_id"
    profiles ||--o{ wallet_ledger : "student_id"
    profiles ||--o| id_cards : "student_id"
    profiles ||--o{ orders : "student_id"
    profiles ||--o{ notifications : "user_id"
    profiles ||--o{ complaints : "student_id"
    profiles ||--o{ feedback : "student_id"

    id_cards ||--o| card_pins : "card_id"
    id_cards ||--o{ card_check_ins : "card_id"

    stalls ||--o{ menu_items : "stall_id"
    categories ||--o{ menu_items : "category_id"
    stalls ||--o{ orders : "stall_id"
    pickup_slots ||--o{ orders : "pickup_slot_id"

    menu_items ||--o{ order_items : "food_item_id"
    menu_items ||--o{ price_history : "food_item_id"
    menu_items ||--o{ wastage_records : "food_item_id"

    orders ||--o{ order_items : "order_id"
    orders ||--o{ order_status_history : "order_id"
    orders ||--o{ payments : "order_id"
    orders ||--o| feedback : "order_id"
```

## Table Summary (27 Tables)

| # | Table | Primary Key | Purpose |
|---|---|---|---|
| 1 | `canteens` | `id` | Campus canteen config (`code`, operating hours, `daily_token_limit`) |
| 2 | `profiles` | `id` | Users (`student`, `staff`, `admin`), `firebase_uid`, `password_hash`, `permissions`, `assigned_stall_ids`, `is_sandbox_demo` |
| 3 | `sessions` | `token_hash` | Opaque bearer sessions (SHA-256 hashed) with `expires_at` |
| 4 | `wallets` | `student_id` | Student demo wallet balance, `max_balance`, `version` |
| 5 | `wallet_ledger` | `id` | Immutable wallet debit/credit/refund/adjustment ledger with `idempotency_key` |
| 6 | `id_cards` | `id` | Campus ID card UID, `is_frozen`, `last_check_in_at`, lockout counters (`failed_pin_attempts`, `first_failed_at`, `locked_until`) |
| 7 | `card_pins` | `card_id` | Separate scrypt-hashed 4–6 digit card PIN |
| 8 | `card_check_ins` | `id` | Historical tap-in records used to audit lunch meal eligibility |
| 9 | `stalls` | `id` | Food counters with hours, prep capacity, popularity, active flag |
| 10 | `categories` | `id` | Menu categories with `slug` and `requires_lunch_check_in` flag |
| 11 | `pickup_slots` | `id` | Timed pickup windows tracking `portions_booked` vs `max_portions` |
| 12 | `menu_items` | `id` | Dishes with `price`, `stock_count`, `manual_available`, `is_archived`, `is_restock_eligible`, `requires_lunch_check_in`, dietary/allergen arrays |
| 13 | `token_counters` | `(canteen_id, token_date)` | Atomic daily counter per canteen in `Asia/Kolkata` operating date |
| 14 | `orders` | `id` | Order header, token (`NC-001..999`), server-computed totals, `prep_started`, `ready_at`, `expiry_processed`, `qr_signature`, `idempotency_key` |
| 15 | `order_items` | `id` | Line-item snapshot (`name_snapshot`, `unit_price`, `is_restock_eligible`, `notes`) |
| 16 | `order_status_history` | `id` | Timestamped transition history per order |
| 17 | `payments` | `id` | Payment records (`wallet`, `upi_demo`, `cash_counter`, `card_counter`) with `is_simulated` flag |
| 18 | `ingredients` | `id` | Raw kitchen inventory items with thresholds and suppliers |
| 19 | `stock_transactions` | `id` | Stock movement ledger for menu items and ingredients |
| 20 | `wastage_records` | `id` | Logged food wastage from kitchen reporting, post-prep cancellations, and expired cooked orders |
| 21 | `notifications` | `id` | Role- or user-targeted in-app notifications with `is_read` |
| 22 | `announcements` | `id` | Admin broadcast notices (`all`, `students`, `staff`) |
| 23 | `complaints` | `id` | Student support tickets with status, priority, assignee, internal note, and resolution |
| 24 | `feedback` | `id` | One-per-order (`order_id` unique) 1–5 star rating for collected orders |
| 25 | `price_history` | `id` | Versioned audit trail of menu price changes (`old_price`, `new_price`, `changed_by`) |
| 26 | `system_settings` | `key` | JSONB app settings (`app_settings`: `demoMode`, tax rate, wallet cap, grace period, token limit, closure notice) |
| 27 | `audit_logs` | `id` | Append-only security and operational audit trail |

## Key Indexes & Constraints

- `idx_profiles_role_status` on `profiles (role, status)`
- `idx_sessions_profile` on `sessions (profile_id)`
- `idx_wallet_ledger_student` on `wallet_ledger (student_id, created_at)`
- `idx_card_checkins_student` on `card_check_ins (student_id, checked_in_at)`
- `idx_menu_items_stall_avail` on `menu_items (stall_id, manual_available)`
- `idx_orders_canteen_status_created` on `orders (canteen_id, status, created_at)`
- `idx_orders_student_created` on `orders (student_id, created_at)`
- `idx_orders_canteen_date_token` (UNIQUE) on `orders (canteen_id, token_date, token)`
- `idx_notifications_target` on `notifications (target_role, user_id, created_at)`
- `idx_price_history_item` on `price_history (food_item_id, effective_at)`
- `idx_audit_logs_created` & `idx_audit_logs_actor` on `audit_logs`
