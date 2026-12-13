-- Phase 2: size / variant and category per item (both optional, old items keep working)
ALTER TABLE products ADD COLUMN size TEXT;
ALTER TABLE products ADD COLUMN category TEXT;
CREATE INDEX IF NOT EXISTS ix_products_category ON products(category);
