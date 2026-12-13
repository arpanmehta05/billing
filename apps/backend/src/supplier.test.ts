// Suppliers khata: what the shop owes (mirror of udhaar)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayIso } from '@bill/shared';
import { openDb } from './db/connection.ts';
import { MIGRATIONS } from './db/migrate.ts';
import { createDashboardService } from './services/dashboard.service.ts';
import { createProductService } from './services/product.service.ts';
import { createPurchaseService } from './services/purchase.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';
import { createSupplierService } from './services/supplier.service.ts';

function setup() {
  const db = openDb(':memory:');
  const settings = createSettingsService(db);
  const stock = createStockService(db);
  settings.update({ ...settings.get(), scheme: 'unregistered' }); // no GST: 100 x 350 = 35000
  const item = createProductService(db).create({ name: 'Cement', unit: 'bag', salePricePaise: 40000, purchasePricePaise: 35000, minStockAlert: 0, gstRate: 0 });
  const purchases = createPurchaseService(db, settings, stock);
  const suppliers = createSupplierService(db);
  const buy = (o: object = {}) => purchases.create({ supplierName: 'Punjab Cement Agency', items: [{ productId: item.id, qty: 100, costPaise: 35000 }], ...o });
  return { db, settings, stock, purchases, suppliers, buy };
}

test('purchase paid in full (the default) adds the supplier but nothing to pay', () => {
  const { suppliers, buy } = setup();
  const p = buy();
  assert.equal(p.totalPaise, 3500000);
  assert.equal(p.paidNowPaise, 3500000);
  const s = suppliers.get(p.supplierId!);
  assert.equal(s.name, 'Punjab Cement Agency');
  assert.equal(s.balancePaise, 0);
});

test('pay later and part payment go to the khata; same name finds the same supplier', () => {
  const { suppliers, buy } = setup();
  const a = buy({ paidPaise: 0 });                                       // owes 35000
  const b = buy({ supplierName: '  punjab cement   agency ', paidPaise: 1000000, payMode: 'upi' }); // owes 25000 more
  assert.equal(a.supplierId, b.supplierId);
  assert.equal(suppliers.get(a.supplierId!).balancePaise, 6000000);
  const list = suppliers.list({ dueOnly: true });
  assert.equal(list.totalDuePaise, 6000000);
  assert.equal(list.dueCount, 1);
});

test('payment diya reduces the balance; undo brings it back; the khata runs in order', () => {
  const { suppliers, buy } = setup();
  const id = buy({ paidPaise: 500000 }).supplierId!;                    // 35000 - 5000 = 30000
  let s = suppliers.addPayment({ supplierId: id, amountPaise: 2000000, mode: 'bank' });
  assert.equal(s.balancePaise, 1000000);
  const led = suppliers.ledger(id);
  assert.deepEqual(led.entries.map((e) => [e.kind, e.debitPaise, e.creditPaise, e.balancePaise]),
    [['purchase', 3500000, 0, 3500000], ['payment', 0, 500000, 3000000], ['payment', 0, 2000000, 1000000]]);
  assert.match(led.entries[1].ref, /@purchase/);
  s = suppliers.cancelPayment(led.entries[2].id);
  assert.equal(s.balancePaise, 3000000);
  assert.throws(() => suppliers.cancelPayment(led.entries[2].id), /already cancelled/);
  assert.throws(() => suppliers.addPayment({ supplierId: id, amountPaise: 0, mode: 'cash' }), /amount/);
  assert.throws(() => suppliers.addPayment({ supplierId: id, amountPaise: 100, mode: 'cash', paidOn: '2999-01-01' }), /future/);
});

test('suppliers: opening balance, unique names, GSTIN and mobile checks', () => {
  const { suppliers } = setup();
  const s = suppliers.create({ name: 'Ludhiana Paints', phone: '98140 11223', openingBalancePaise: 1250000 });
  assert.equal(s.balancePaise, 1250000);
  assert.equal(s.phone, '9814011223');
  assert.throws(() => suppliers.create({ name: 'ludhiana  paints' }), /already exists/);
  assert.throws(() => suppliers.create({ name: 'X', gstin: '03ABC' }), /GSTIN/);
  assert.throws(() => suppliers.create({ name: 'X', phone: '123' }), /10 digits/);
  assert.equal(suppliers.list({ search: 'paint' }).rows.length, 1);
});

test('dashboard: supplier paid in cash today comes out of the cash drawer; payable total shows', () => {
  const { db, settings, stock, suppliers, buy } = setup();
  const id = buy({ paidPaise: 0 }).supplierId!;
  suppliers.addPayment({ supplierId: id, amountPaise: 300000, mode: 'cash', paidOn: todayIso() });
  suppliers.addPayment({ supplierId: id, amountPaise: 200000, mode: 'upi' });
  const d = createDashboardService(db, settings, stock).get();
  assert.equal(d.today.paidOutPaise, 500000);
  assert.equal(d.today.cashInHandPaise, -300000);
  assert.deepEqual(d.payable, { totalDuePaise: 3000000, dueCount: 1 });
});

test('migration: purchases from before the supplier khata become suppliers but owe nothing', () => {
  const db = openDb(':memory:');
  db.exec(`INSERT INTO purchases (supplier_name, invoice_date, taxable_paise, total_paise) VALUES ('Old Traders', '2026-01-05', 100, 100)`);
  // re-run the last migration's data step the way an old database would see it
  db.exec(`UPDATE purchases SET on_khata = 0, supplier_id = NULL; DELETE FROM suppliers;`);
  db.exec(MIGRATIONS[12].slice(MIGRATIONS[12].indexOf('INSERT INTO suppliers (name, gstin)')));
  const s = createSupplierService(db).list();
  assert.equal(s.rows.length, 1);
  assert.equal(s.rows[0].name, 'Old Traders');
  assert.equal(s.rows[0].balancePaise, 0);
  assert.equal(s.rows[0].lastPurchaseOn, '2026-01-05');
});
