-- Phase 1, item search: other names per item ("kohni, mod") and a fast "how often sold" lookup for ranking.
ALTER TABLE products ADD COLUMN aliases TEXT;
CREATE INDEX IF NOT EXISTS ix_bill_items_product ON bill_items(product_id);
