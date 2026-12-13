-- Purchase entry: stock comes IN. Tax split kept for input-credit (ITC) reporting.
CREATE TABLE purchases (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_name TEXT NOT NULL,
  supplier_gstin TEXT,
  invoice_no    TEXT,
  invoice_date  TEXT NOT NULL,
  notes         TEXT,
  interstate    INTEGER NOT NULL DEFAULT 0,
  taxable_paise INTEGER NOT NULL,
  cgst_paise    INTEGER NOT NULL DEFAULT 0,
  sgst_paise    INTEGER NOT NULL DEFAULT 0,
  igst_paise    INTEGER NOT NULL DEFAULT 0,
  total_paise   INTEGER NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX ix_purchases_date ON purchases(invoice_date);

CREATE TABLE purchase_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  purchase_id   INTEGER NOT NULL REFERENCES purchases(id),
  product_id    INTEGER NOT NULL REFERENCES products(id),
  name          TEXT NOT NULL,
  unit          TEXT NOT NULL,
  qty           REAL NOT NULL,
  cost_paise    INTEGER NOT NULL,
  gst_rate      INTEGER NOT NULL,
  taxable_paise INTEGER NOT NULL,
  cgst_paise    INTEGER NOT NULL DEFAULT 0,
  sgst_paise    INTEGER NOT NULL DEFAULT 0,
  igst_paise    INTEGER NOT NULL DEFAULT 0,
  total_paise   INTEGER NOT NULL
);
CREATE INDEX ix_purchase_items_purchase ON purchase_items(purchase_id);
