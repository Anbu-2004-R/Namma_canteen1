-- ============================================================================
-- Namma Canteen — Track B PostgreSQL Reference Migration (27 Tables + RLS)
-- ============================================================================
-- NOTE: The active AI Studio deployment uses Cloud SQL for PostgreSQL managed
-- directly by Drizzle ORM (`src/db/schema.ts`). This file is a standalone
-- PostgreSQL / Supabase portability reference matching that exact schema plus
-- example Row-Level Security (RLS) policies when using Supabase Auth.
-- ============================================================================

CREATE TABLE IF NOT EXISTS canteens (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  operating_start TEXT NOT NULL DEFAULT '07:30',
  operating_end TEXT NOT NULL DEFAULT '19:30',
  daily_token_limit INTEGER NOT NULL DEFAULT 900,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  status TEXT NOT NULL DEFAULT 'active',
  roll_number TEXT,
  department TEXT,
  canteen_id TEXT REFERENCES canteens(id),
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  dietary_preferences JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferences JSONB NOT NULL DEFAULT '{"spiceLevel":"medium","defaultPaymentMethod":"wallet","notifyOrderUpdates":true,"notifyAnnouncements":true,"notifyPromos":false}'::jsonb,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_stall_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_sandbox_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_profiles_role_status ON profiles (role, status);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_profile ON sessions (profile_id);

CREATE TABLE IF NOT EXISTS wallets (
  student_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
  max_balance NUMERIC(12, 2) NOT NULL DEFAULT 2000.00,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_ledger (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  balance_after NUMERIC(12, 2) NOT NULL,
  reference TEXT NOT NULL,
  reason TEXT,
  idempotency_key TEXT UNIQUE,
  actor_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_student ON wallet_ledger (student_id, created_at);

CREATE TABLE IF NOT EXISTS id_cards (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  card_uid TEXT NOT NULL UNIQUE,
  is_frozen BOOLEAN NOT NULL DEFAULT FALSE,
  last_check_in_at TIMESTAMPTZ,
  failed_pin_attempts INTEGER NOT NULL DEFAULT 0,
  first_failed_at TIMESTAMPTZ,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS card_pins (
  card_id TEXT PRIMARY KEY REFERENCES id_cards(id) ON DELETE CASCADE,
  pin_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS card_check_ins (
  id TEXT PRIMARY KEY,
  card_id TEXT NOT NULL REFERENCES id_cards(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  canteen_id TEXT NOT NULL REFERENCES canteens(id),
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_card_checkins_student ON card_check_ins (student_id, checked_in_at);

CREATE TABLE IF NOT EXISTS stalls (
  id TEXT PRIMARY KEY,
  canteen_id TEXT NOT NULL REFERENCES canteens(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  opening_time TEXT NOT NULL DEFAULT '07:30 AM',
  closing_time TEXT NOT NULL DEFAULT '07:00 PM',
  prep_capacity_per_period INTEGER NOT NULL DEFAULT 20,
  popularity_score INTEGER NOT NULL DEFAULT 80,
  historical_demand_index DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stalls_canteen ON stalls (canteen_id);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  requires_lunch_check_in BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS pickup_slots (
  id TEXT PRIMARY KEY,
  canteen_id TEXT NOT NULL REFERENCES canteens(id),
  slot_time TEXT NOT NULL,
  label TEXT NOT NULL,
  max_portions INTEGER NOT NULL DEFAULT 60,
  portions_booked INTEGER NOT NULL DEFAULT 0,
  max_orders INTEGER,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_pickup_slots_canteen ON pickup_slots (canteen_id);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  stall_id TEXT NOT NULL REFERENCES stalls(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  tamil_name TEXT,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
  prep_minutes INTEGER NOT NULL DEFAULT 5,
  stock_count INTEGER NOT NULL DEFAULT 0 CHECK (stock_count >= 0),
  daily_cap INTEGER,
  manual_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  is_restock_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  requires_lunch_check_in BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  dietary_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  allergens JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_menu_items_stall_avail ON menu_items (stall_id, manual_available);

CREATE TABLE IF NOT EXISTS token_counters (
  canteen_id TEXT NOT NULL REFERENCES canteens(id),
  token_date TEXT NOT NULL,
  last_number INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (canteen_id, token_date)
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  token_date TEXT NOT NULL,
  canteen_id TEXT NOT NULL REFERENCES canteens(id),
  stall_id TEXT NOT NULL REFERENCES stalls(id),
  student_id TEXT REFERENCES profiles(id),
  student_name TEXT NOT NULL,
  pickup_slot_id TEXT REFERENCES pickup_slots(id),
  pickup_label TEXT,
  status TEXT NOT NULL DEFAULT 'received',
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  subtotal NUMERIC(10, 2) NOT NULL,
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  total NUMERIC(10, 2) NOT NULL,
  prep_started BOOLEAN NOT NULL DEFAULT FALSE,
  ready_at TIMESTAMPTZ,
  expiry_processed BOOLEAN NOT NULL DEFAULT FALSE,
  missed_resolution TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  qr_signature TEXT,
  on_behalf BOOLEAN NOT NULL DEFAULT FALSE,
  cancel_reason_code TEXT,
  cancel_note TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_canteen_status_created ON orders (canteen_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_student_created ON orders (student_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_canteen_date_token ON orders (canteen_id, token_date, token);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  food_item_id TEXT NOT NULL REFERENCES menu_items(id),
  name_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL,
  is_restock_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);

CREATE TABLE IF NOT EXISTS order_status_history (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  actor_label TEXT NOT NULL,
  note TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON order_status_history (order_id, changed_at);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  token_snapshot TEXT NOT NULL,
  student_name TEXT NOT NULL,
  method TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL,
  reference TEXT NOT NULL,
  recorded_by TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments (order_id);

CREATE TABLE IF NOT EXISTS ingredients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  current_stock DOUBLE PRECISION NOT NULL DEFAULT 0,
  reserved_stock DOUBLE PRECISION NOT NULL DEFAULT 0,
  min_threshold DOUBLE PRECISION NOT NULL DEFAULT 5,
  supplier TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_transactions (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_name TEXT NOT NULL,
  type TEXT NOT NULL,
  delta DOUBLE PRECISION NOT NULL,
  unit TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor_label TEXT NOT NULL,
  order_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_tx_created ON stock_transactions (created_at);

CREATE TABLE IF NOT EXISTS wastage_records (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  food_item_id TEXT NOT NULL REFERENCES menu_items(id),
  food_item_name TEXT NOT NULL,
  portions INTEGER NOT NULL CHECK (portions > 0),
  estimated_cost NUMERIC(10, 2) NOT NULL,
  reason TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wastage_created ON wastage_records (created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  target_role TEXT NOT NULL,
  user_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_target ON notifications (target_role, user_id, created_at);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'all',
  published_by TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_announcements_published ON announcements (published_at);

CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  order_id TEXT,
  token_snapshot TEXT,
  stall_id TEXT,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  assignee_name TEXT,
  resolution TEXT,
  internal_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_complaints_student ON complaints (student_id, created_at);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  token_snapshot TEXT NOT NULL,
  student_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  stall_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feedback_stall ON feedback (stall_id);

CREATE TABLE IF NOT EXISTS price_history (
  id TEXT PRIMARY KEY,
  food_item_id TEXT NOT NULL REFERENCES menu_items(id),
  food_item_name TEXT NOT NULL,
  old_price NUMERIC(10, 2) NOT NULL,
  new_price NUMERIC(10, 2) NOT NULL,
  changed_by TEXT NOT NULL,
  approved_by TEXT,
  source TEXT NOT NULL DEFAULT 'direct',
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_price_history_item ON price_history (food_item_id, effective_at);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_label TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_id);

-- ============================================================================
-- Reference Row-Level Security (for Supabase direct-client deployments)
-- All writes to sensitive tables (wallets, wallet_ledger, card_pins, orders,
-- audit_logs) should remain restricted to the backend/service role or SECURITY
-- DEFINER RPCs.
-- ============================================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE id_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE card_pins ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE stalls ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE pickup_slots ENABLE ROW LEVEL SECURITY;

-- Public read-only catalog
CREATE POLICY catalog_menu_read ON menu_items FOR SELECT USING (NOT is_archived);
CREATE POLICY catalog_stalls_read ON stalls FOR SELECT USING (TRUE);
CREATE POLICY catalog_categories_read ON categories FOR SELECT USING (TRUE);
CREATE POLICY catalog_slots_read ON pickup_slots FOR SELECT USING (TRUE);

-- Strict student isolation (assumes JWT `sub` matches `profiles.id` or `firebase_uid`)
CREATE POLICY profiles_self_read ON profiles FOR SELECT
  USING (auth.uid()::text = id OR auth.uid()::text = firebase_uid);
CREATE POLICY wallets_self_read ON wallets FOR SELECT
  USING (auth.uid()::text = student_id);
CREATE POLICY wallet_ledger_self_read ON wallet_ledger FOR SELECT
  USING (auth.uid()::text = student_id);
CREATE POLICY id_cards_self_read ON id_cards FOR SELECT
  USING (auth.uid()::text = student_id);
-- No SELECT/UPDATE policy on card_pins: accessible strictly to service role
CREATE POLICY orders_self_read ON orders FOR SELECT
  USING (auth.uid()::text = student_id);
CREATE POLICY order_items_self_read ON order_items FOR SELECT
  USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND auth.uid()::text = o.student_id));
CREATE POLICY complaints_self_read ON complaints FOR SELECT
  USING (auth.uid()::text = student_id);
CREATE POLICY feedback_self_read ON feedback FOR SELECT
  USING (auth.uid()::text = student_id);
CREATE POLICY notifications_self_read ON notifications FOR SELECT
  USING (auth.uid()::text = user_id OR target_role = 'all');
