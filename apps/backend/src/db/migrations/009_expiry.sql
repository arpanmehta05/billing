-- Phase 3: expiry date (YYYY-MM-DD) on the item = earliest expiry of the stock in hand, and on each purchase line
ALTER TABLE products ADD COLUMN expiry_date TEXT;
ALTER TABLE purchase_items ADD COLUMN expiry_date TEXT;
CREATE INDEX IF NOT EXISTS ix_products_expiry ON products(expiry_date) WHERE expiry_date IS NOT NULL;
