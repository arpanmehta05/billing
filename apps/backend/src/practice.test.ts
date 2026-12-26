// hands-on practice shop: made up, in memory, never the real data
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db/connection.ts';
import { createBillingService } from './services/billing.service.ts';
import { createProductService } from './services/product.service.ts';
import { createPractice, openPracticeDb } from './services/practice.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

test('practice shop: has its own items, keeps the shop name, never touches the real shop', () => {
  const real = openDb(':memory:');
  const settings = createSettingsService(real);
  // the strictest real shop: GST, prefix, name and mobile required
  settings.update({ ...settings.get(), shopName: 'Gupta Hardware', scheme: 'regular', gstin: '27AAPFU0939F1ZV', billPrefix: 'GST', customerMode: 'full', requireName: true, requirePhone: true });
  const before = settings.get();

  const p = openPracticeDb(settings.get());
  assert.equal(p.name, ':memory:'); // no file is made
  const ps = createSettingsService(p);
  const nal = createProductService(p).list({ search: 'nal' }).rows[0];
  const bill = createBillingService(p, ps, createStockService(p)).createBill({ items: [{ productId: nal.id, qty: 2 }], paymentMode: 'cash' });
  assert.equal(ps.get().shopName, 'Gupta Hardware');
  assert.equal(bill.totalPaise, 36000);

  assert.deepEqual(settings.get(), before);
  assert.equal(createProductService(real).list().total, 0);
  assert.equal(createBillingService(real, settings, createStockService(real)).list().total, 0);
  p.close();
  assert.throws(() => ps.get()); // gone
});

test('practice also opens on a brand new app', () => {
  const p = openPracticeDb(createSettingsService(openDb(':memory:')).get());
  assert.ok(createProductService(p).list({ lowStock: true }).total > 0); // something to order
  p.close();
});

test('practice: a step that was shown is taken back, so it can be done by hand', () => {
  const p = createPractice(createSettingsService(openDb(':memory:')).get());
  const bills = () => { const s = createSettingsService(p.db); return createBillingService(p.db, s, createStockService(p.db)); };
  const nal = () => createProductService(p.db).list({ search: 'nal' }).rows[0];
  p.save(0);
  const sell = () => bills().createBill({ items: [{ productId: nal().id, qty: 2 }], paymentMode: 'cash' });
  const shown = sell();
  assert.equal(nal().currentStock, 18);
  for (let again = 0; again < 2; again++) { // demo, then "show again"
    p.load(0);
    assert.equal(bills().list().total, 0);
    assert.equal(nal().currentStock, 20);
    assert.equal(sell().billNo, shown.billNo); // writable, and the same bill number comes again
  }
  assert.throws(() => p.load(7), /not found/);
  p.close();
});
