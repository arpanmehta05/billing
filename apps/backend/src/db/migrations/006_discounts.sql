-- Discounts. Line discounts already live in bill_items.discount_paise; these keep the bill-level view
-- for reprints: the % the shopkeeper typed and the total rupees given off.
ALTER TABLE bills ADD COLUMN bill_discount_pct REAL    NOT NULL DEFAULT 0;
ALTER TABLE bills ADD COLUMN discount_paise    INTEGER NOT NULL DEFAULT 0;
