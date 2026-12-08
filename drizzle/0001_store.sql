CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  street TEXT NOT NULL,
  address_number TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  complement TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  delivery_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL,
  payment_id TEXT,
  preference_id TEXT
);
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at);
CREATE TABLE IF NOT EXISTS inventory (
  product_id INTEGER NOT NULL,
  size TEXT NOT NULL,
  color TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity >= 0),
  PRIMARY KEY(product_id,size,color)
);
CREATE TABLE IF NOT EXISTS waitlist (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  product_id INTEGER NOT NULL,
  size TEXT NOT NULL,
  color TEXT NOT NULL,
  customer_phone TEXT NOT NULL
);
