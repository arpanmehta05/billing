import { LABEL_SQL } from './product.service.ts';
import { createCustomerService } from './customer.service.ts';
import { GSTIN_RE, PAYMENT_MODES, effectiveScheme, isValidGstin, calcBill, isInterstate, isPct, lineDiscountPaise, normalizeMobile } from '@bill/shared';
import type { Bill, BillInput, BillItem, BillListQuery, BillListResult, BillSummary, CreateBillResult } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import type { SettingsService } from './settings.service.ts';
import type { StockService } from './stock.service.ts';

const BILL_COLS = `id, bill_no AS billNo, bill_date AS billDate, status, customer_name AS customerName,
  customer_phone AS customerPhone, customer_address AS customerAddress,
  customer_gstin AS customerGstin, customer_state AS customerState, taxable_paise AS taxablePaise, cgst_paise AS cgstPaise, sgst_paise AS sgstPaise, igst_paise AS igstPaise,
  interstate, round_off_paise AS roundOffPaise, total_paise AS totalPaise, payment_mode AS paymentMode,
  bill_discount_pct AS billDiscountPct, discount_paise AS discountPaise, customer_id AS customerId,
  scheme, shop_gstin AS shopGstin`;

const ITEM_COLS = `product_id AS productId, name, hsn, unit, qty, price_paise AS pricePaise,
  discount_paise AS discountPaise, gst_rate AS gstRate, taxable_paise AS taxablePaise, cgst_paise AS cgstPaise,
  sgst_paise AS sgstPaise, igst_paise AS igstPaise, total_paise AS totalPaise`;

/** Indian financial year: Apr-Mar. 2026-11-15 -> '2026-27' */
export function fyOf(d = new Date()): string {
  const start = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** today as YYYY-MM-DD in local time (same clock as date('now','localtime')) */
const todayLocal = () => new Date().toLocaleDateString('sv-SE');

type BillRow = Omit<BillSummary, 'interstate'> & { interstate: number; scheme: Bill['scheme'] | null; shopGstin: string | null };
const toSummary = <T extends BillRow>(r: T): Omit<T, 'interstate'> & { interstate: boolean } => ({ ...r, interstate: !!r.interstate });

export function createBillingService(db: Db, settings: SettingsService, stock: StockService) {
  const customers = createCustomerService(db);
  const get = (id: number): Bill => {
    const row = db.prepare(`SELECT ${BILL_COLS} FROM bills WHERE id = ?`).get(id) as BillRow | undefined;
    if (!row) throw new Error('Bill not found');
    const bill = toSummary(row);
    const items = db.prepare(`SELECT ${ITEM_COLS} FROM bill_items WHERE bill_id = ? ORDER BY id`).all(id) as BillItem[];
    return { ...bill, scheme: bill.scheme ?? settings.get().scheme, items };
  };

  /** gap-free per financial year; runs inside the createBill transaction so a rollback frees the number */
  const nextBillNo = (prefix: string | null): string => {
    // each prefix runs its own gap-free series: GST/2026-27/0001 starts at 1 even if 2026-27/0143 came before
    const fy = prefix ? `${prefix}/${fyOf()}` : fyOf();
    const { last_no } = db
      .prepare(
        `INSERT INTO bill_counters (fy, last_no) VALUES (?, 1)
         ON CONFLICT(fy) DO UPDATE SET last_no = last_no + 1 RETURNING last_no`,
      )
      .get(fy) as { last_no: number };
    return `${fy}/${String(last_no).padStart(4, '0')}`;
  };

  return {
    get,

    createBill(input: BillInput): CreateBillResult {
      if (!input.items?.length) throw new Error('Cart is empty');
      if (!(PAYMENT_MODES as readonly string[]).includes(input.paymentMode)) throw new Error('Invalid payment mode');

      const billPct = input.billDiscountPct ?? 0;
      if (!isPct(billPct)) throw new Error('Bill discount must be between 0 and 100%');
      const gstin = input.customerGstin?.trim().toUpperCase() || null;
      if (gstin && !GSTIN_RE.test(gstin)) throw new Error('Invalid customer GSTIN');
      if (gstin && !isValidGstin(gstin)) throw new Error('Customer GSTIN looks mistyped: the last character does not match');

      const customerName = input.customerName?.trim() || null;
      const phoneText = input.customerPhone?.trim() || null;
      const phone = phoneText ? normalizeMobile(phoneText) : null;
      if (phoneText && !phone) throw new Error('Mobile number must be 10 digits (e.g. 98765 43210)');

      return db.transaction((): CreateBillResult => {
        const shop = settings.get();
        if (shop.requireName && !customerName) throw new Error('Customer name is required (see Settings)');
        if (shop.requirePhone && !phone) throw new Error('Customer mobile number is required (see Settings)');
        // udhaar must be traceable to a person who can be called
        if (input.paymentMode === 'credit' && (!customerName || !phone) && !input.customerId)
          throw new Error('Udhaar needs the customer name and mobile number');
        const customerId = customers.resolveForBill({
          customerId: input.customerId, name: customerName, phone,
          address: input.customerAddress?.trim() || null, gstin, state: input.customerState?.trim() || null,
        });
        if (input.paymentMode === 'credit' && !customerId) throw new Error('Udhaar needs the customer name and mobile number');
        const scheme = effectiveScheme(shop, todayLocal());
        const applyTax = scheme === 'regular';
        const interstate = applyTax && isInterstate(shop.gstin, gstin);

        const lines = input.items.map((it) => {
          if (!(it.qty > 0)) throw new Error('Quantity must be greater than 0');
          const p = db
            .prepare(`SELECT id, ${LABEL_SQL} AS name, hsn, unit, sale_price_paise AS price, gst_rate AS gstRate FROM products WHERE id = ? AND is_active = 1`)
            .get(it.productId) as { id: number; name: string; hsn: string | null; unit: string; price: number; gstRate: number } | undefined;
          if (!p) throw new Error(`Product ${it.productId} not found`);
          const linePct = it.discountPct ?? 0;
          if (!isPct(linePct)) throw new Error(`Discount for ${p.name} must be between 0 and 100%`);
          const pricePaise = it.pricePaise ?? p.price;
          if (!Number.isInteger(pricePaise) || pricePaise < 0) throw new Error(`Invalid rate for ${p.name}`);
          // rupee discount is worked out here, never trusted from the screen
          return { p, qty: it.qty, pricePaise, discountPaise: lineDiscountPaise(it.qty, pricePaise, linePct, billPct) };
        });

        const totals = calcBill(
          lines.map((l) => ({ qty: l.qty, pricePaise: l.pricePaise, gstRate: l.p.gstRate, discountPaise: l.discountPaise })),
          { inclusive: shop.priceInclusive, applyTax, interstate },
        );

        const billId = db
          .prepare(
            `INSERT INTO bills (bill_no, bill_date, customer_name, customer_phone, customer_address, customer_gstin, customer_state, taxable_paise, cgst_paise, sgst_paise,
               igst_paise, interstate, round_off_paise, total_paise, payment_mode, bill_discount_pct, discount_paise, customer_id, scheme, shop_gstin)
               VALUES (?, date('now','localtime'), ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          )
          .run(
            nextBillNo(shop.billPrefix), customerName, phone,
            input.customerAddress?.trim() || null, gstin, input.customerState?.trim() || null,
            totals.taxablePaise, totals.cgstPaise, totals.sgstPaise, totals.igstPaise, interstate ? 1 : 0, totals.roundOffPaise, totals.grandTotalPaise, input.paymentMode,
            billPct, lines.reduce((sum, l) => sum + l.discountPaise, 0), customerId,
            scheme, scheme === 'unregistered' ? null : shop.gstin,
          ).lastInsertRowid as number;

        const insItem = db.prepare(
          `INSERT INTO bill_items (bill_id, product_id, name, hsn, unit, qty, price_paise, discount_paise, gst_rate,
             taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        );
        const negativeStock: string[] = [];
        lines.forEach((l, i) => {
          const t = totals.lines[i];
          insItem.run(billId, l.p.id, l.p.name, l.p.hsn, l.p.unit, l.qty, l.pricePaise, l.discountPaise,
            applyTax ? l.p.gstRate : 0, t.taxablePaise, t.cgstPaise, t.sgstPaise, t.igstPaise, t.totalPaise);
          // shopkeepers often sell before entering stock: warn, never block
          if (stock.applyDelta(l.p.id, -l.qty, 'Sale', billId) < 0) negativeStock.push(l.p.name);
        });

        return { ...get(billId), negativeStock };
      })();
    },

    /** Keeps the bill number (no gaps), returns stock. */
    cancelBill(id: number): Bill {
      db.transaction(() => {
        const b = get(id);
        if (b.status === 'cancelled') throw new Error('Bill already cancelled');
        db.prepare("UPDATE bills SET status = 'cancelled' WHERE id = ?").run(id);
        for (const it of b.items) stock.applyDelta(it.productId, it.qty, 'Cancel', id);
      })();
      return get(id);
    },

    list({ dateFrom, dateTo, paymentMode, page = 1, limit = 50 }: BillListQuery = {}): BillListResult {
      const where: string[] = ['1=1'];
      const args: unknown[] = [];
      if (paymentMode) { where.push('payment_mode = ?'); args.push(paymentMode); }
      if (dateFrom) { where.push('bill_date >= ?'); args.push(dateFrom); }
      if (dateTo) { where.push('bill_date <= ?'); args.push(dateTo); }
      const w = where.join(' AND ');
      const total = (db.prepare(`SELECT COUNT(*) AS n FROM bills WHERE ${w}`).get(...args) as { n: number }).n;
      const rows = db
        .prepare(`SELECT ${BILL_COLS} FROM bills WHERE ${w} ORDER BY id DESC LIMIT ? OFFSET ?`)
        .all(...args, limit, (Math.max(page, 1) - 1) * limit) as BillRow[];
      return { rows: rows.map(toSummary), total };
    },
  };
}
export type BillingService = ReturnType<typeof createBillingService>;
