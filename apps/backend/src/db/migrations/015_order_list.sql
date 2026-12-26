-- "To order": what is finished in the shop and has to be bought. product_id is empty for things not in Items yet.
CREATE TABLE IF NOT EXISTS order_items (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER REFERENCES products(id),
  name       TEXT NOT NULL,
  unit       TEXT NOT NULL DEFAULT '',
  qty        REAL,                       -- how much to order; may be left open
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','arrived','removed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  closed_at  TEXT
);
CREATE INDEX IF NOT EXISTS ix_order_items_status ON order_items(status);

-- "Saman liya": goods taken on credit, only the amount. Kept apart from purchases so the GST registers stay correct.
CREATE TABLE IF NOT EXISTS supplier_goods (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id  INTEGER NOT NULL REFERENCES suppliers(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  taken_on     TEXT NOT NULL,
  note         TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS ix_supplier_goods_supplier ON supplier_goods(supplier_id);
