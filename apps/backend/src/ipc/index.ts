import { ipcMain } from 'electron';
import type { Db } from '../db/connection.ts';
import { createBillingService } from '../services/billing.service.ts';
import { createCustomerService } from '../services/customer.service.ts';
import { createDashboardService } from '../services/dashboard.service.ts';
import { createOrderService } from '../services/order.service.ts';
import { createProductService } from '../services/product.service.ts';
import { createPurchaseService } from '../services/purchase.service.ts';
import { createReportService } from '../services/report.service.ts';
import { createSettingsService } from '../services/settings.service.ts';
import { createStockService } from '../services/stock.service.ts';
import { createSupplierService } from '../services/supplier.service.ts';
import { registerPrintIpc } from './print.ts';

export function registerIpc(db: Db): void {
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
  registerPrintIpc();

  // one line per channel; services stay Electron-free
  ipcMain.handle('product:list', (_e, q) => product.list(q));
  ipcMain.handle('product:taxCheck', () => product.taxCheck());
  ipcMain.handle('product:byBarcode', (_e, code: string) => product.findByBarcode(code) ?? null);
  ipcMain.handle('product:create', (_e, input) => product.create(input));
  ipcMain.handle('product:update', (_e, { id, input }) => product.update(id, input));
  ipcMain.handle('product:import', (_e, rows) => product.importMany(rows));
  ipcMain.handle('product:exportCsv', () => product.exportCsv());
  ipcMain.handle('product:delete', (_e, id: number) => product.softDelete(id));

  ipcMain.handle('settings:get', () => settings.get());
  ipcMain.handle('settings:update', (_e, s) => settings.update(s));

  ipcMain.handle('bill:create', (_e, input) => billing.createBill(input));
  ipcMain.handle('bill:get', (_e, id: number) => billing.get(id));
  ipcMain.handle('bill:list', (_e, q) => billing.list(q));
  ipcMain.handle('bill:cancel', (_e, id: number) => billing.cancelBill(id));

  ipcMain.handle('customer:list', (_e, q) => customer.list(q));
  ipcMain.handle('customer:get', (_e, id: number) => customer.get(id));
  ipcMain.handle('customer:create', (_e, input) => customer.create(input));
  ipcMain.handle('customer:update', (_e, { id, input }) => customer.update(id, input));
  ipcMain.handle('customer:ledger', (_e, id: number) => customer.ledger(id));
  ipcMain.handle('customer:pay', (_e, input) => customer.addPayment(input));
  ipcMain.handle('customer:cancelPayment', (_e, id: number) => customer.cancelPayment(id));

  ipcMain.handle('supplier:list', (_e, q) => supplier.list(q));
  ipcMain.handle('supplier:get', (_e, id: number) => supplier.get(id));
  ipcMain.handle('supplier:create', (_e, input) => supplier.create(input));
  ipcMain.handle('supplier:update', (_e, { id, input }) => supplier.update(id, input));
  ipcMain.handle('supplier:ledger', (_e, id: number) => supplier.ledger(id));
  ipcMain.handle('supplier:pay', (_e, input) => supplier.addPayment(input));
  ipcMain.handle('supplier:goods', (_e, input) => supplier.addGoods(input));
  ipcMain.handle('supplier:cancelGoods', (_e, id: number) => supplier.cancelGoods(id));
  ipcMain.handle('supplier:cancelPayment', (_e, id: number) => supplier.cancelPayment(id));

  ipcMain.handle('stock:purchase', (_e, input) => purchase.create(input));
  ipcMain.handle('stock:purchaseGet', (_e, id: number) => purchase.get(id));
  ipcMain.handle('stock:purchaseList', (_e, q) => purchase.list(q));

  ipcMain.handle('stock:orders', () => order.list());
  ipcMain.handle('stock:orderAdd', (_e, input) => order.add(input));
  ipcMain.handle('stock:orderQty', (_e, input) => order.setQty(input));
  ipcMain.handle('stock:orderRemove', (_e, id: number) => order.remove(id));
  ipcMain.handle('stock:orderArrived', (_e, input) => order.arrived(input));

  ipcMain.handle('report:dashboard', () => dashboard.get());
  ipcMain.handle('report:gstSummary', (_e, month: string) => report.gstSummary(month));
  ipcMain.handle('report:stockValuation', () => report.stockValuation());
  ipcMain.handle('report:salesRegisterCsv', (_e, r) => report.salesRegisterCsv(r));
  ipcMain.handle('report:purchaseRegisterCsv', (_e, r) => report.purchaseRegisterCsv(r));
}
