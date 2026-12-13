-- Suppliers khata: the opposite of udhaar. Purchases on credit add to what the shop OWES; "payment diya" brings it down.
-- Balance is never stored: opening + khata purchases - active payments.
CREATE TABLE suppliers (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  name                  TEXT NOT NULL,
  phone                 TEXT,
  address               TEXT,
  gstin                 TEXT,
  opening_balance_paise INTEGER NOT NULL DEFAULT 0,    -- owed before the app (old diary)
  notes                 TEXT,
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE UNIQUE INDEX ux_suppliers_name ON suppliers(lower(name)) WHERE is_active = 1;

-- on_khata: purchases from now on count in the supplier's khata. Older purchases (entered before this
-- existed) were settled outside the app, so they stay out of the balance.
ALTER TABLE purchases ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id);
ALTER TABLE purchases ADD COLUMN on_khata INTEGER NOT NULL DEFAULT 0;
CREATE INDEX ix_purchases_supplier ON purchases(supplier_id);

-- money paid to a supplier; purchase_id is set when it was paid with the purchase itself. Wrong entries are cancelled, never deleted.
CREATE TABLE supplier_payments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id  INTEGER NOT NULL REFERENCES suppliers(id),
  purchase_id  INTEGER REFERENCES purchases(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  mode         TEXT NOT NULL DEFAULT 'cash' CHECK (mode IN ('cash','upi','bank','cheque')),
  paid_on      TEXT NOT NULL,
  note         TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX ix_supplier_payments_supplier ON supplier_payments(supplier_id);

-- suppliers from earlier purchases, so they show up as suggestions
INSERT INTO suppliers (name, gstin)
  SELECT MAX(trim(supplier_name)), MAX(supplier_gstin) FROM purchases GROUP BY lower(trim(supplier_name));
UPDATE purchases SET supplier_id = (SELECT s.id FROM suppliers s WHERE lower(s.name) = lower(trim(purchases.supplier_name)));
