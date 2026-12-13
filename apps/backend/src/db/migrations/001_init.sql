-- Money = integer paise. Quantities = REAL (loose kg / litre).
CREATE TABLE products (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT NOT NULL,
  barcode              TEXT,
  hsn                  TEXT,
  unit                 TEXT NOT NULL DEFAULT 'pcs',
  sale_price_paise     INTEGER NOT NULL DEFAULT 0,
  purchase_price_paise INTEGER NOT NULL DEFAULT 0,
  current_stock        REAL NOT NULL DEFAULT 0,
  min_stock_alert      REAL NOT NULL DEFAULT 5,
  gst_rate             INTEGER NOT NULL DEFAULT 0,
  is_active            INTEGER NOT NULL DEFAULT 1,
  created_at           TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
-- soft-deleted products free their barcode
CREATE UNIQUE INDEX ux_products_barcode ON products(barcode) WHERE is_active = 1 AND barcode IS NOT NULL;
CREATE INDEX ix_products_name ON products(name);

CREATE TABLE shop_settings (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  shop_name       TEXT NOT NULL,
  gstin           TEXT,
  address         TEXT,
  phone           TEXT,
  scheme          TEXT NOT NULL DEFAULT 'regular' CHECK (scheme IN ('regular','composition','unregistered')),
  price_inclusive INTEGER NOT NULL DEFAULT 1
);
INSERT INTO shop_settings (id, shop_name) VALUES (1, 'My Shop');

CREATE TABLE bill_counters (
  fy      TEXT PRIMARY KEY,      -- '2026-27'
  last_no INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE bills (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_no        TEXT NOT NULL UNIQUE,
  bill_date      TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  customer_name  TEXT,
  customer_phone TEXT,
  taxable_paise  INTEGER NOT NULL,
  cgst_paise     INTEGER NOT NULL,
  sgst_paise     INTEGER NOT NULL,
  round_off_paise INTEGER NOT NULL DEFAULT 0,
  total_paise    INTEGER NOT NULL,
  payment_mode   TEXT NOT NULL DEFAULT 'cash',
  created_at     TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX ix_bills_date ON bills(bill_date);

-- snapshot columns: later product edits never change old bills
CREATE TABLE bill_items (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id        INTEGER NOT NULL REFERENCES bills(id),
  product_id     INTEGER NOT NULL REFERENCES products(id),
  name           TEXT NOT NULL,
  hsn            TEXT,
  unit           TEXT NOT NULL,
  qty            REAL NOT NULL,
  price_paise    INTEGER NOT NULL,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  gst_rate       INTEGER NOT NULL,
  taxable_paise  INTEGER NOT NULL,
  cgst_paise     INTEGER NOT NULL,
  sgst_paise     INTEGER NOT NULL,
  total_paise    INTEGER NOT NULL
);
CREATE INDEX ix_bill_items_bill ON bill_items(bill_id);

CREATE TABLE stock_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  change_qty REAL NOT NULL,          -- +50 purchase, -2 sale
  reason     TEXT NOT NULL,          -- Opening | Sale | Purchase | Damage | Cancel
  ref_id     INTEGER,                -- bill id etc.
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX ix_stock_logs_product ON stock_logs(product_id);
