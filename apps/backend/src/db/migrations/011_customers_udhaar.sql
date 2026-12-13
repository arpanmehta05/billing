-- Phase 5: customers and udhaar (credit) khata.
-- Balance is never stored: opening + active udhaar bills - active payments, so it can't drift.
CREATE TABLE customers (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  name                  TEXT NOT NULL,
  phone                 TEXT,                          -- plain 10 digits
  address               TEXT,
  gstin                 TEXT,
  state                 TEXT,
  opening_balance_paise INTEGER NOT NULL DEFAULT 0,    -- udhaar from before the app (old diary)
  notes                 TEXT,
  is_active             INTEGER NOT NULL DEFAULT 1,
  created_at            TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE UNIQUE INDEX ux_customers_phone ON customers(phone) WHERE phone IS NOT NULL AND is_active = 1;
CREATE INDEX ix_customers_name ON customers(name);

ALTER TABLE bills ADD COLUMN customer_id INTEGER REFERENCES customers(id);
CREATE INDEX ix_bills_customer ON bills(customer_id);

-- "Payment mila": money received against udhaar. A wrong entry is cancelled, never deleted.
CREATE TABLE customer_payments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id  INTEGER NOT NULL REFERENCES customers(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  mode         TEXT NOT NULL DEFAULT 'cash' CHECK (mode IN ('cash','upi','bank','cheque')),
  paid_on      TEXT NOT NULL,
  note         TEXT,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX ix_customer_payments_customer ON customer_payments(customer_id);

-- old udhaar bills that already carry a name + phone become customers, so their balance shows up
INSERT INTO customers (name, phone)
  SELECT MAX(customer_name), customer_phone FROM bills
  WHERE payment_mode = 'credit' AND customer_phone GLOB '[6-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'
    AND customer_name IS NOT NULL
  GROUP BY customer_phone;
UPDATE bills SET customer_id = (SELECT c.id FROM customers c WHERE c.phone = bills.customer_phone)
  WHERE customer_phone IS NOT NULL;
