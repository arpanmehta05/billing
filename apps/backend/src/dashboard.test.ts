// Phase 6: home screen numbers
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayIso } from '@bill/shared';
import { openDb } from './db/connection.ts';
import { createBillingService } from './services/billing.service.ts';
import { createCustomerService } from './services/customer.service.ts';
import { createDashboardService } from './services/dashboard.service.ts';
import { createProductService } from './services/product.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

test('dashboard: today by mode, udhaar paid back in cash counts as cash in hand, cancelled bills ignored', () => {
  const db = openDb(':memory:');
  const products = createProductService(db);
  const settings = createSettingsService(db);
  const stock = createStockService(db);
  const billing = createBillingService(db, settings, stock);
  const customers = createCustomerService(db);
  settings.update({ ...settings.get(), scheme: 'unregistered', priceInclusive: true });
  const cement = products.create({ name: 'Cement', unit: 'bag', salePricePaise: 40000, purchasePricePaise: 35000, minStockAlert: 5, gstRate: 0, openingStock: 10 });
  products.create({ name: 'Putty', unit: 'bag', salePricePaise: 50000, purchasePricePaise: 40000, minStockAlert: 5, gstRate: 0, openingStock: 2 });
  const sell = (qty: number, paymentMode: 'cash' | 'upi' | 'credit', o: object = {}) =>
    billing.createBill({ items: [{ productId: cement.id, qty }], paymentMode, ...o });

  sell(1, 'cash');                                                     // 400 cash
  sell(2, 'upi');                                                      // 800 upi
  const u = sell(3, 'credit', { customerName: 'Ramesh', customerPhone: '9876543210' }); // 1200 udhaar
  const gone = sell(1, 'cash');
  billing.cancelBill(gone.id);                                       // not counted
  customers.addPayment({ customerId: u.customerId!, amountPaise: 50000, mode: 'cash', paidOn: todayIso() }); // 500 back in cash

  const d = createDashboardService(db, settings, stock).get();
  assert.equal(d.today.bills, 3);
  assert.equal(d.today.salesPaise, 240000);
  assert.equal(d.today.byMode.cash, 40000);
  assert.equal(d.today.byMode.upi, 80000);
  assert.equal(d.today.byMode.credit, 120000);
  assert.equal(d.today.receivedPaise, 50000);
  assert.equal(d.today.cashInHandPaise, 90000);
  assert.equal(d.month.salesPaise, 240000);
  assert.equal(d.last7.length, 7);
  assert.equal(d.last7[6].date, todayIso());
  assert.equal(d.last7[6].salesPaise, 240000);
  assert.equal(d.udhaar.totalDuePaise, 70000);
  assert.equal(d.udhaar.top[0].name, 'Ramesh');
  // cement 10 - 6 sold (cancelled one returned) = 4 < 5; putty 2 < 5
  assert.equal(d.lowStock.count, 2);
  assert.equal(d.stockValuePaise, 4 * 35000 + 2 * 40000);
  assert.equal(d.recentBills.length, 4);
});
