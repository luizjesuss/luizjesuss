ALTER TABLE orders ADD COLUMN customer_phone_normalized TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN reserved_items_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE orders ADD COLUMN client_request_id TEXT;
ALTER TABLE orders ADD COLUMN request_fingerprint TEXT;

CREATE TABLE IF NOT EXISTS customers (
  phone TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  postal_code TEXT NOT NULL DEFAULT '',
  street TEXT NOT NULL DEFAULT '',
  address_number TEXT NOT NULL DEFAULT '',
  neighborhood TEXT NOT NULL DEFAULT '',
  complement TEXT NOT NULL DEFAULT '',
  address_reference TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS product_records (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
  category TEXT NOT NULL,
  detail TEXT NOT NULL,
  image TEXT NOT NULL,
  options_json TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS orders_customer_phone_idx ON orders(customer_phone_normalized);
CREATE UNIQUE INDEX IF NOT EXISTS orders_client_request_idx ON orders(client_request_id);
