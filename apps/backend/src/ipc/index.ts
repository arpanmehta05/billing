import { ipcMain } from 'electron';
import type { Db } from '../db/connection.ts';
import { createBillingService } from '../services/billing.service.ts';
import { createCustomerService } from '../services/customer.service.ts';
import { createDashboardService } from '../services/dashboard.service.ts';
import { createOrderService } from '../services/order.service.ts';
import { createPractice } from '../services/practice.service.ts';
import { createProductService } from '../services/product.service.ts';
import { createPurchaseService } from '../services/purchase.service.ts';
import { createReportService } from '../services/report.service.ts';
import { createSettingsService } from '../services/settings.service.ts';
import { createStockService } from '../services/stock.service.ts';
import { createSupplierService } from '../services/supplier.service.ts';
import { registerPrintIpc } from './print.ts';

/** everything the screens can ask for, on one database */
function createServices(db: Db) {
  const product = createProductService(db);
  const settings = createSettingsService(db);
  const stock = createStockService(db);
  const billing = createBillingService(db, settings, stock);
  const purchase = createPurchaseService(db, settings, stock);
  const order = createOrderService(db, stock);
  const report = createReportService(db);
  const customer = createCustomerService(db);
  const supplier = createSupplierService(db);
  const dashboard = createDashboardService(db, settings, stock);
  return { product, settings, billing, purchase, order, report, customer, supplier, dashboard };
}

export function registerIpc(db: Db): void {
  const real = createServices(db);
  /** what the screens work on right now: the shop, or the practice shop */
  let s = real;
  let practice: ReturnType<typeof createPractice> | null = null;
  registerPrintIpc();

  // hands-on practice: true = a new made-up shop, false = back to the real one and the made-up one is gone;
  // save / load = remember or bring back how the made-up shop looked before a step
  ipcMain.handle('app:practice', (_e, p: boolean | { save: number } | { load: number }) => {
    if (typeof p === 'boolean') {
      s = real;
      practice?.close();
      practice = p ? createPractice(real.settings.get()) : null;
    } else if (!practice) throw new Error('Practice is not open');
    else if ('save' in p) return practice.save(p.save);
    else practice.load(p.load);
    if (practice) s = createServices(practice.db);
  });

  // one line per channel; services stay Electron-free
  ipcMain.handle('product:list', (_e, q) => s.product.list(q));
  ipcMain.handle('product:taxCheck', () => s.product.taxCheck());
  ipcMain.handle('product:byBarcode', (_e, code: string) => s.product.findByBarcode(code) ?? null);
  ipcMain.handle('product:create', (_e, input) => s.product.create(input));
  ipcMain.handle('product:update', (_e, { id, input }) => s.product.update(id, input));
  ipcMain.handle('product:import', (_e, rows) => s.product.importMany(rows));
  ipcMain.handle('product:exportCsv', () => s.product.exportCsv());
  ipcMain.handle('product:delete', (_e, id: number) => s.product.softDelete(id));

  ipcMain.handle('settings:get', () => s.settings.get());
  ipcMain.handle('settings:isFresh', () => s.settings.isFresh());
  ipcMain.handle('settings:update', (_e, input) => s.settings.update(input));

  ipcMain.handle('bill:create', (_e, input) => s.billing.createBill(input));
  ipcMain.handle('bill:get', (_e, id: number) => s.billing.get(id));
  ipcMain.handle('bill:list', (_e, q) => s.billing.list(q));
  ipcMain.handle('bill:cancel', (_e, id: number) => s.billing.cancelBill(id));

  ipcMain.handle('customer:list', (_e, q) => s.customer.list(q));
  ipcMain.handle('customer:get', (_e, id: number) => s.customer.get(id));
  ipcMain.handle('customer:create', (_e, input) => s.customer.create(input));
  ipcMain.handle('customer:update', (_e, { id, input }) => s.customer.update(id, input));
  ipcMain.handle('customer:ledger', (_e, id: number) => s.customer.ledger(id));
  ipcMain.handle('customer:pay', (_e, input) => s.customer.addPayment(input));
  ipcMain.handle('customer:cancelPayment', (_e, id: number) => s.customer.cancelPayment(id));

  ipcMain.handle('supplier:list', (_e, q) => s.supplier.list(q));
  ipcMain.handle('supplier:get', (_e, id: number) => s.supplier.get(id));
  ipcMain.handle('supplier:create', (_e, input) => s.supplier.create(input));
  ipcMain.handle('supplier:update', (_e, { id, input }) => s.supplier.update(id, input));
  ipcMain.handle('supplier:ledger', (_e, id: number) => s.supplier.ledger(id));
  ipcMain.handle('supplier:pay', (_e, input) => s.supplier.addPayment(input));
  ipcMain.handle('supplier:goods', (_e, input) => s.supplier.addGoods(input));
  ipcMain.handle('supplier:cancelGoods', (_e, id: number) => s.supplier.cancelGoods(id));
  ipcMain.handle('supplier:cancelPayment', (_e, id: number) => s.supplier.cancelPayment(id));

  ipcMain.handle('stock:purchase', (_e, input) => s.purchase.create(input));
  ipcMain.handle('stock:purchaseGet', (_e, id: number) => s.purchase.get(id));
  ipcMain.handle('stock:purchaseList', (_e, q) => s.purchase.list(q));

  ipcMain.handle('stock:orders', () => s.order.list());
  ipcMain.handle('stock:orderAdd', (_e, input) => s.order.add(input));
  ipcMain.handle('stock:orderQty', (_e, input) => s.order.setQty(input));
  ipcMain.handle('stock:orderRemove', (_e, id: number) => s.order.remove(id));
  ipcMain.handle('stock:orderArrived', (_e, input) => s.order.arrived(input));

  ipcMain.handle('report:dashboard', () => s.dashboard.get());
  ipcMain.handle('report:gstSummary', (_e, month: string) => s.report.gstSummary(month));
  ipcMain.handle('report:stockValuation', () => s.report.stockValuation());
  ipcMain.handle('report:salesRegisterCsv', (_e, r) => s.report.salesRegisterCsv(r));
  ipcMain.handle('report:purchaseRegisterCsv', (_e, r) => s.report.purchaseRegisterCsv(r));
}
