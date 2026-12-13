-- Phase 7: GST registration
-- Each bill remembers the shop's scheme + GSTIN at the time it was made, so turning GST on later
-- never changes how old bills print.
ALTER TABLE bills ADD COLUMN scheme TEXT;
ALTER TABLE bills ADD COLUMN shop_gstin TEXT;
UPDATE bills SET scheme = (SELECT scheme FROM shop_settings WHERE id = 1),
                 shop_gstin = (SELECT CASE WHEN scheme = 'unregistered' THEN NULL ELSE gstin END FROM shop_settings WHERE id = 1);

ALTER TABLE shop_settings ADD COLUMN gst_from TEXT;
ALTER TABLE shop_settings ADD COLUMN bill_prefix TEXT;

-- a shop can't be on a GST scheme without a GSTIN: such shops are really "not registered yet"
UPDATE shop_settings SET scheme = 'unregistered' WHERE scheme <> 'unregistered' AND (gstin IS NULL OR gstin = '');
