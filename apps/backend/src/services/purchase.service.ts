import { LABEL_SQL } from './product.service.ts';
import { GSTIN_RE, RECEIPT_MODES, calcBill, isInterstate, isIsoDate, todayIso } from '@bill/shared';
import type { Purchase, PurchaseInput, PurchaseItem, PurchaseListQuery, PurchaseListResult, PurchaseSummary } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import type { SettingsService } from './settings.service.ts';
import type { StockService } from './stock.service.ts';
import { createSupplierService } from './supplier.service.ts';

const COLS = `id, supplier_name AS supplierName, supplier_gstin AS supplierGstin, invoice_no AS invoiceNo,
  invoice_date AS invoiceDate, notes, interstate, taxable_paise AS taxablePaise, cgst_paise AS cgstPaise,
  sgst_paise AS sgstPaise, igst_paise AS igstPaise, total_paise AS totalPaise, supplier_id AS supplierId, on_khata AS onKhata,
  (SELECT COALESCE(SUM(amount_paise), 0) FROM supplier_payments x WHERE x.purchase_id = purchases.id AND x.status = 'active') AS paidNowPaise`;

const ITEM_COLS = `product_id AS productId, name, unit, qty, cost_paise AS costPaise, gst_rate AS gstRate, expiry_date AS expiryDate,
  taxable_paise AS taxablePaise, cgst_paise AS cgstPaise, sgst_paise AS sgstPaise, igst_paise AS igstPaise,
  total_paise AS totalPaise`;

type Row = Omit<PurchaseSummary, 'interstate' | 'onKhata'> & { interstate: number; onKhata: number };
const toSummary = (r: Row): PurchaseSummary => ({ ...r, interstate: !!r.interstate, onKhata: !!r.onKhata });

export function createPurchaseService(db: Db, settings: SettingsService, stock: StockService) {
  const suppliers = createSupplierService(db);
  const get = (id: number): Purchase => {
    const row = db.prepare(`SELECT ${COLS} FROM purchases WHERE id = ?`).get(id) as Row | undefined;
    if (!row) throw new Error('Purchase not found');
    const items = db.prepare(`SELECT ${ITEM_COLS} FROM purchase_items WHERE purchase_id = ? ORDER BY id`).all(id) as PurchaseItem[];
    return { ...toSummary(row), items };
  };

  return {
    get,

    /** One transaction: purchase + items + stock plus + last cost price. */
    create(input: PurchaseInput): Purchase {
      const supplier = String(input.supplierName ?? '').replace(/\s+/g, ' ').trim();
      if (!supplier) throw new Error('Supplier name is required');
      if (!input.items?.length) throw new Error('Add at least one item');
      const gstin = input.supplierGstin?.trim().toUpperCase() || null;
      if (gstin && !GSTIN_RE.test(gstin)) throw new Error('Invalid supplier GSTIN');
      const date = input.invoiceDate?.trim() || new Date().toLocaleDateString('sv-SE');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid invoice date');
      if (input.paidPaise !== undefined && (!Number.isInteger(input.paidPaise) || input.paidPaise < 0)) throw new Error('Invalid amount paid');
      const payMode = input.payMode ?? 'cash';
      if (!(RECEIPT_MODES as readonly string[]).includes(payMode)) throw new Error('Invalid payment mode');

      return db.transaction((): Purchase => {
        const shop = settings.get();
        const supplierId = suppliers.resolveForPurchase({ supplierId: input.supplierId, name: supplier, gstin });
        const applyTax = shop.scheme === 'regular'; // only regular shops claim input credit
        const interstate = applyTax && isInterstate(shop.gstin, gstin);

        const lines = input.items.map((it) => {
          if (!(it.qty > 0)) throw new Error('Quantity must be greater than 0');
          if (!Number.isInteger(it.costPaise) || it.costPaise < 0) throw new Error('Invalid cost price');
          const expiry = it.expiryDate || null;
          if (expiry && !isIsoDate(expiry)) throw new Error('Invalid expiry date');
          const p = db
            .prepare(`SELECT id, ${LABEL_SQL} AS name, unit, gst_rate AS gstRate FROM products WHERE id = ? AND is_active = 1`)
            .get(it.productId) as { id: number; name: string; unit: string; gstRate: number } | undefined;
          if (!p) throw new Error(`Product ${it.productId} not found`);
          return { p, qty: it.qty, cost: it.costPaise, expiry };
        });

        const t = calcBill(
          lines.map((l) => ({ qty: l.qty, pricePaise: l.cost, gstRate: l.p.gstRate })),
          { inclusive: false, applyTax, interstate },
        );

        const id = db
          .prepare(
            `INSERT INTO purchases (supplier_name, supplier_gstin, invoice_no, invoice_date, notes, interstate,
               taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise, supplier_id, on_khata) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1)`,
          )
          .run(supplier, gstin, input.invoiceNo?.trim() || null, date, input.notes?.trim() || null, interstate ? 1 : 0,
            t.taxablePaise, t.cgstPaise, t.sgstPaise, t.igstPaise, t.grandTotalPaise - t.roundOffPaise, supplierId).lastInsertRowid as number;
        // paid now (default: all of it); the rest stays in the supplier's khata
        const total = t.grandTotalPaise - t.roundOffPaise;
        const paid = input.paidPaise ?? total;
        if (paid > 0) suppliers.payWithPurchase(supplierId, id, paid, payMode, date > todayIso() ? todayIso() : date);

        const ins = db.prepare(
          `INSERT INTO purchase_items (purchase_id, product_id, name, unit, qty, cost_paise, gst_rate, taxable_paise,
             cgst_paise, sgst_paise, igst_paise, total_paise, expiry_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        );
        // the item's expiry follows its OLDEST stock: a new lot only replaces the date once old stock is gone,
        // otherwise the earlier of the two dates stays, so the alert is never hidden by fresh stock
        const setExpiry = db.prepare(
          `UPDATE products SET expiry_date = CASE
             WHEN expiry_date IS NULL OR current_stock <= 0 THEN @exp
             WHEN @exp < expiry_date THEN @exp ELSE expiry_date END
           WHERE id = @id`,
        );
        const setCost = db.prepare('UPDATE products SET purchase_price_paise = ? WHERE id = ?');
        lines.forEach((l, i) => {
          const x = t.lines[i];
          ins.run(id, l.p.id, l.p.name, l.p.unit, l.qty, l.cost, applyTax ? l.p.gstRate : 0,
            x.taxablePaise, x.cgstPaise, x.sgstPaise, x.igstPaise, x.totalPaise, l.expiry);
          if (l.expiry) setExpiry.run({ exp: l.expiry, id: l.p.id }); // before the stock goes up: "old stock gone" is judged on the old level
          stock.applyDelta(l.p.id, l.qty, 'Purchase', id);
          setCost.run(l.cost, l.p.id);
        });
        return get(id);
      })();
    },

    list({ dateFrom, dateTo, page = 1, limit = 50 }: PurchaseListQuery = {}): PurchaseListResult {
      const where = ['1=1'];
      const args: unknown[] = [];
      if (dateFrom) { where.push('invoice_date >= ?'); args.push(dateFrom); }
      if (dateTo) { where.push('invoice_date <= ?'); args.push(dateTo); }
      const w = where.join(' AND ');
      const total = (db.prepare(`SELECT COUNT(*) AS n FROM purchases WHERE ${w}`).get(...args) as { n: number }).n;
      const rows = db
        .prepare(`SELECT ${COLS} FROM purchases WHERE ${w} ORDER BY invoice_date DESC, id DESC LIMIT ? OFFSET ?`)
        .all(...args, limit, (Math.max(page, 1) - 1) * limit) as Row[];
      return { rows: rows.map(toSummary), total };
    },
  };
}
export type PurchaseService = ReturnType<typeof createPurchaseService>;
