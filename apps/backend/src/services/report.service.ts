import { LABEL_SQL } from './product.service.ts';
import type { DateRange, GstRow, GstSection, GstSummary, StockValuation, StockValuationRow } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import { rupees, toCsv } from './csv.ts';

const ZERO = { taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };

function section(rows: GstRow[], docCount: number): GstSection {
  const totals = rows.reduce(
    (s, r) => ({
      taxablePaise: s.taxablePaise + r.taxablePaise,
      cgstPaise: s.cgstPaise + r.cgstPaise,
      sgstPaise: s.sgstPaise + r.sgstPaise,
      igstPaise: s.igstPaise + r.igstPaise,
    }),
    ZERO,
  );
  return { rows, totals, docCount };
}

function range(col: string, { dateFrom, dateTo }: DateRange) {
  const where = ['1=1'];
  const args: string[] = [];
  if (dateFrom) { where.push(`${col} >= ?`); args.push(dateFrom); }
  if (dateTo) { where.push(`${col} <= ?`); args.push(dateTo); }
  return { w: where.join(' AND '), args };
}

export function createReportService(db: Db) {
  return {
    /** Output tax (active bills) vs input tax (purchases) for one month, grouped by GST rate. */
    gstSummary(month: string): GstSummary {
      if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Month must be YYYY-MM');
      const sales = db
        .prepare(
          `SELECT bi.gst_rate AS gstRate, SUM(bi.taxable_paise) AS taxablePaise, SUM(bi.cgst_paise) AS cgstPaise,
             SUM(bi.sgst_paise) AS sgstPaise, SUM(bi.igst_paise) AS igstPaise
           FROM bill_items bi JOIN bills b ON b.id = bi.bill_id
           WHERE b.status = 'active' AND b.scheme = 'regular' AND substr(b.bill_date, 1, 7) = ? GROUP BY bi.gst_rate ORDER BY bi.gst_rate`,
        )
        .all(month) as GstRow[];
      const bills = (db.prepare("SELECT COUNT(*) AS n FROM bills WHERE status='active' AND scheme='regular' AND substr(bill_date,1,7)=?").get(month) as { n: number }).n;
      const purchases = db
        .prepare(
          `SELECT pi.gst_rate AS gstRate, SUM(pi.taxable_paise) AS taxablePaise, SUM(pi.cgst_paise) AS cgstPaise,
             SUM(pi.sgst_paise) AS sgstPaise, SUM(pi.igst_paise) AS igstPaise
           FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id
           WHERE substr(p.invoice_date, 1, 7) = ? GROUP BY pi.gst_rate ORDER BY pi.gst_rate`,
        )
        .all(month) as GstRow[];
      const pCount = (db.prepare('SELECT COUNT(*) AS n FROM purchases WHERE substr(invoice_date,1,7)=?').get(month) as { n: number }).n;

      const s = section(sales, bills);
      const p = section(purchases, pCount);
      const cgst = s.totals.cgstPaise - p.totals.cgstPaise;
      const sgst = s.totals.sgstPaise - p.totals.sgstPaise;
      const igst = s.totals.igstPaise - p.totals.igstPaise;
      return { month, sales: s, purchases: p, net: { cgstPaise: cgst, sgstPaise: sgst, igstPaise: igst, totalPaise: cgst + sgst + igst } };
    },

    /** Stock at cost. Negative stock counts as zero value. */
    stockValuation(): StockValuation {
      const rows = db
        .prepare(
          `SELECT id, ${LABEL_SQL} AS name, unit, current_stock AS stock, purchase_price_paise AS costPaise,
             CAST(ROUND(MAX(current_stock, 0) * purchase_price_paise) AS INTEGER) AS valuePaise,
             sale_price_paise AS salePricePaise,
             CAST(ROUND(MAX(current_stock, 0) * sale_price_paise) AS INTEGER) AS saleValuePaise
           FROM products WHERE is_active = 1 ORDER BY lower(name), lower(coalesce(size, ''))`,
        )
        .all() as StockValuationRow[];
      return {
        rows,
        totalCostValuePaise: rows.reduce((s, r) => s + r.valuePaise, 0),
        totalSaleValuePaise: rows.reduce((s, r) => s + r.saleValuePaise, 0),
      };
    },

    salesRegisterCsv(r: DateRange = {}): string {
      const { w, args } = range('bill_date', r);
      const rows = db
        .prepare(
          `SELECT bill_no, bill_date, customer_name, customer_gstin, customer_state, taxable_paise, cgst_paise, sgst_paise,
             igst_paise, round_off_paise, total_paise, payment_mode, status FROM bills WHERE ${w} ORDER BY id`,
        )
        .all(...args) as Record<string, string | number | null>[];
      return toCsv(
        ['Bill No', 'Date', 'Customer', 'Customer GSTIN', 'State', 'Taxable', 'CGST', 'SGST', 'IGST', 'Round Off', 'Total', 'Payment', 'Status'],
        rows.map((x) => [x.bill_no, x.bill_date, x.customer_name, x.customer_gstin, x.customer_state,
          rupees(x.taxable_paise as number), rupees(x.cgst_paise as number), rupees(x.sgst_paise as number), rupees(x.igst_paise as number),
          rupees(x.round_off_paise as number), rupees(x.total_paise as number), x.payment_mode, x.status]),
      );
    },

    purchaseRegisterCsv(r: DateRange = {}): string {
      const { w, args } = range('invoice_date', r);
      const rows = db
        .prepare(
          `SELECT invoice_date, invoice_no, supplier_name, supplier_gstin, taxable_paise, cgst_paise, sgst_paise, igst_paise,
             total_paise FROM purchases WHERE ${w} ORDER BY invoice_date, id`,
        )
        .all(...args) as Record<string, string | number | null>[];
      return toCsv(
        ['Date', 'Invoice No', 'Supplier', 'Supplier GSTIN', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'],
        rows.map((x) => [x.invoice_date, x.invoice_no, x.supplier_name, x.supplier_gstin,
          rupees(x.taxable_paise as number), rupees(x.cgst_paise as number), rupees(x.sgst_paise as number),
          rupees(x.igst_paise as number), rupees(x.total_paise as number)]),
      );
    },
  };
}
export type ReportService = ReturnType<typeof createReportService>;
