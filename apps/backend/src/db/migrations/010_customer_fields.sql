-- Phase 4: what the billing screen asks about the customer
-- customer_mode: 'simple' = name + mobile (walk-in shop), 'full' = address / GSTIN / state shown too (B2B)
ALTER TABLE shop_settings ADD COLUMN customer_mode TEXT NOT NULL DEFAULT 'simple';
ALTER TABLE shop_settings ADD COLUMN require_name  INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shop_settings ADD COLUMN require_phone INTEGER NOT NULL DEFAULT 0;
