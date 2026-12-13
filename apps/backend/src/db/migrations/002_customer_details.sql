-- B2B invoices print the receiver block: name, address, GSTIN, state
ALTER TABLE bills ADD COLUMN customer_address TEXT;
ALTER TABLE bills ADD COLUMN customer_gstin   TEXT;
ALTER TABLE bills ADD COLUMN customer_state   TEXT;
