import { BILL_PREFIX_RE, CUSTOMER_MODES, GSTIN_RE, PRINT_FORMATS, SCHEMES, UPI_RE, isIsoDate, isValidGstin } from '@bill/shared';
import type { ShopSettings } from '@bill/shared';
import type { Db } from '../db/connection.ts';

const SELECT = `SELECT shop_name AS shopName, gstin, pan, address, phone, email, deals_in AS dealsIn,
                  bank_details AS bankDetails, terms, print_format AS printFormat, scheme, price_inclusive AS priceInclusive,
                  upi_id AS upiId, upi_name AS upiName, payment_qr AS paymentQr, show_payment_qr AS showPaymentQr,
                  customer_mode AS customerMode, require_name AS requireName, require_phone AS requirePhone,
                  gst_from AS gstFrom, bill_prefix AS billPrefix
                FROM shop_settings WHERE id = 1`;

/** uploaded QR images are stored in the DB; keep them small so backups stay light */
const MAX_QR_BYTES = 1_500_000;
const QR_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

type Row = Omit<ShopSettings, 'priceInclusive' | 'showPaymentQr' | 'requireName' | 'requirePhone'> &
  { priceInclusive: number; showPaymentQr: number; requireName: number; requirePhone: number };

export function createSettingsService(db: Db) {
  const get = (): ShopSettings => {
    const r = db.prepare(SELECT).get() as Row;
    return { ...r, priceInclusive: !!r.priceInclusive, showPaymentQr: !!r.showPaymentQr, requireName: !!r.requireName, requirePhone: !!r.requirePhone };
  };
  return {
    get,
    /** just installed: no shop name typed and nothing entered. A restored or older shop is never asked again. */
    isFresh(): boolean {
      return !!db.prepare(`SELECT 1 FROM shop_settings WHERE id = 1 AND shop_name = 'My Shop'
        AND NOT EXISTS (SELECT 1 FROM products) AND NOT EXISTS (SELECT 1 FROM bills)
        AND NOT EXISTS (SELECT 1 FROM customers) AND NOT EXISTS (SELECT 1 FROM suppliers)`).get();
    },
    update(s: ShopSettings): ShopSettings {
      if (!s.shopName?.trim()) throw new Error('Shop name is required');
      if (!(SCHEMES as readonly string[]).includes(s.scheme)) throw new Error('Invalid scheme');
      const gstin = s.gstin?.trim().toUpperCase();
      if (gstin && !GSTIN_RE.test(gstin)) throw new Error('Invalid GSTIN (15 characters, e.g. 03ABCDE1234F1Z5)');
      if (gstin && !isValidGstin(gstin)) throw new Error('GSTIN looks mistyped: the last character does not match. Copy it exactly from the GST certificate');
      if (s.scheme !== 'unregistered' && !gstin) throw new Error('Enter your GSTIN to make GST bills, or choose "Not registered yet"');
      const gstFrom = s.gstFrom?.trim() || null;
      if (gstFrom && !isIsoDate(gstFrom)) throw new Error('Invalid "GST from" date');
      const prefix = s.billPrefix?.trim().toUpperCase() || null;
      if (prefix && !BILL_PREFIX_RE.test(prefix)) throw new Error('Bill number prefix: up to 3 letters or digits (e.g. GST)');
      if (!(PRINT_FORMATS as readonly string[]).includes(s.printFormat)) throw new Error('Invalid print format');
      const upi = s.upiId?.trim();
      if (upi && !UPI_RE.test(upi)) throw new Error('Invalid UPI ID (e.g. shopname@okhdfcbank)');
      const qr = s.paymentQr?.trim() || null;
      if (qr && !QR_DATA_URL_RE.test(qr)) throw new Error('Payment QR must be a PNG, JPG or WEBP image');
      if (qr && qr.length > MAX_QR_BYTES) throw new Error('Payment QR image is too large (max ~1 MB)');
      const mode = s.customerMode ?? 'simple';
      if (!(CUSTOMER_MODES as readonly string[]).includes(mode)) throw new Error('Invalid customer details option');
      const n = (v?: string | null) => v?.trim() || null;
      db.prepare(
        `UPDATE shop_settings SET shop_name=?, gstin=?, pan=?, address=?, phone=?, email=?, deals_in=?, bank_details=?,
           terms=?, print_format=?, scheme=?, price_inclusive=?, upi_id=?, upi_name=?, payment_qr=?, show_payment_qr=?,
           customer_mode=?, require_name=?, require_phone=?, gst_from=?, bill_prefix=? WHERE id=1`,
      ).run(s.shopName.trim(), n(s.gstin)?.toUpperCase() ?? null, n(s.pan)?.toUpperCase() ?? null, n(s.address), n(s.phone),
        n(s.email), n(s.dealsIn), n(s.bankDetails), n(s.terms), s.printFormat, s.scheme, s.priceInclusive ? 1 : 0,
        upi || null, n(s.upiName), qr, s.showPaymentQr === false ? 0 : 1, mode, s.requireName ? 1 : 0, s.requirePhone ? 1 : 0, s.scheme === 'unregistered' ? null : gstFrom, prefix);
      return get();
    },
  };
}
export type SettingsService = ReturnType<typeof createSettingsService>;
