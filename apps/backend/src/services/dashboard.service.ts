import type { Dashboard, ModeSplit } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import { createBillingService } from './billing.service.ts';
import { createCustomerService } from './customer.service.ts';
import { createProductService } from './product.service.ts';
import { createReportService } from './report.service.ts';
import type { SettingsService } from './settings.service.ts';
import type { StockService } from './stock.service.ts';
import { createSupplierService } from './supplier.service.ts';

const split = (rows: { mode: string; amt: number }[]): ModeSplit => {
  const out: ModeSplit = { cash: 0, upi: 0, credit: 0, card: 0, bank: 0, cheque: 0 };
  for (const r of rows) if (r.mode in out) out[r.mode as keyof ModeSplit] += r.amt;
  return out;
};

/** Everything the home screen shows, in one call. Read-only. */
export function createDashboardService(db: Db, settings: SettingsService, stock: StockService) {
  const billing = createBillingService(db, settings, stock);
  const customers = createCustomerService(db);
  const suppliers = createSupplierService(db);
  const products = createProductService(db);
  const report = createReportService(db);

  return {
    get(): Dashboard {
      const sales = (where: string) => {
        const t = db.prepare(`SELECT COUNT(*) n, COALESCE(SUM(total_paise), 0) amt FROM bills WHERE status = 'active' AND ${where}`).get() as { n: number; amt: number };
        const by = db.prepare(`SELECT payment_mode mode, SUM(total_paise) amt FROM bills WHERE status = 'active' AND ${where} GROUP BY payment_mode`)
          .all() as { mode: string; amt: number }[];
        return { bills: t.n, salesPaise: t.amt, byMode: split(by) };
      };
      const received = db.prepare(`SELECT mode, SUM(amount_paise) amt FROM customer_payments
        WHERE status = 'active' AND paid_on = date('now', 'localtime') GROUP BY mode`).all() as { mode: string; amt: number }[];
      const today = sales(`bill_date = date('now', 'localtime')`);
      const receivedByMode = split(received);
      const receivedPaise = received.reduce((s, r) => s + r.amt, 0);
      const paidOut = split(db.prepare(`SELECT mode, SUM(amount_paise) amt FROM supplier_payments
        WHERE status = 'active' AND paid_on = date('now', 'localtime') GROUP BY mode`).all() as { mode: string; amt: number }[]);
      const payable = suppliers.list({ dueOnly: true, limit: 1 });

      const due = customers.list({ dueOnly: true, sort: 'balance', limit: 5 });
      const low = products.list({ lowStock: true, limit: 50 }); // all of them pre-fill the order; the screen shows the first few
      const days = db.prepare(`SELECT bill_date d, SUM(total_paise) amt, COUNT(*) n FROM bills
        WHERE status = 'active' AND bill_date >= date('now', 'localtime', '-6 days') GROUP BY bill_date`).all() as { d: string; amt: number; n: number }[];

      return {
        today: {
          ...today,
          receivedPaise,
          receivedByMode,
          paidOutPaise: paidOut.cash + paidOut.upi + paidOut.bank + paidOut.cheque,
          // money that should be in the drawer today: cash sales + udhaar paid back in cash - suppliers paid in cash
          cashInHandPaise: today.byMode.cash + receivedByMode.cash - paidOut.cash,
        },
        month: sales(`bill_date >= date('now', 'localtime', 'start of month')`),
        last7: Array.from({ length: 7 }, (_, i) => {
          const d = (db.prepare(`SELECT date('now', 'localtime', ?) d`).get(`-${6 - i} days`) as { d: string }).d;
          const r = days.find((x) => x.d === d);
          return { date: d, salesPaise: r?.amt ?? 0, bills: r?.n ?? 0 };
        }),
        udhaar: { totalDuePaise: due.totalDuePaise, dueCount: due.dueCount, top: due.rows },
        payable: { totalDuePaise: payable.totalDuePaise, dueCount: payable.dueCount },
        lowStock: { count: low.total, rows: low.rows },
        expiringCount: products.list({ expiring: true, limit: 1 }).total,
        stockValuePaise: report.stockValuation().totalCostValuePaise,
        recentBills: billing.list({ limit: 8 }).rows,
      };
    },
  };
}
