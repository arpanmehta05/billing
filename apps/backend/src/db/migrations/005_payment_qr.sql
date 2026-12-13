-- Payment QR printed on every bill.
-- upi_id set   -> QR is generated per bill with the amount pre-filled (upi://pay?...&am=)
-- payment_qr   -> fallback: owner's own QR image (PhonePe / GPay / Paytm sticker), stored as a data: URL
ALTER TABLE shop_settings ADD COLUMN upi_id          TEXT;
ALTER TABLE shop_settings ADD COLUMN upi_name        TEXT;
ALTER TABLE shop_settings ADD COLUMN payment_qr      TEXT;
ALTER TABLE shop_settings ADD COLUMN show_payment_qr INTEGER NOT NULL DEFAULT 1;
