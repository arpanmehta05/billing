-- A4 tax invoice: shop header/footer details, IGST, print format
ALTER TABLE shop_settings ADD COLUMN pan          TEXT;
ALTER TABLE shop_settings ADD COLUMN email        TEXT;
ALTER TABLE shop_settings ADD COLUMN deals_in     TEXT;
ALTER TABLE shop_settings ADD COLUMN bank_details TEXT;
ALTER TABLE shop_settings ADD COLUMN terms        TEXT;
ALTER TABLE shop_settings ADD COLUMN print_format TEXT NOT NULL DEFAULT 'a4';

ALTER TABLE bills      ADD COLUMN igst_paise INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bills      ADD COLUMN interstate INTEGER NOT NULL DEFAULT 0;
ALTER TABLE bill_items ADD COLUMN igst_paise INTEGER NOT NULL DEFAULT 0;
