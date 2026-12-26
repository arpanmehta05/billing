// Runs under Electron's Node (better-sqlite3 is built for Electron ABI): see "test" script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db/connection.ts';
import { MIGRATIONS } from './db/migrate.ts';
import { createPurchaseService } from './services/purchase.service.ts';
import { createBillingService, fyOf } from './services/billing.service.ts';
import { createProductService } from './services/product.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

function setup() {
  const db = openDb(':memory:');
  const products = createProductService(db);
  const settings = createSettingsService(db);
  const billing = createBillingService(db, settings, createStockService(db));
  // a GST-registered shop (new shops start as "not registered yet")
  settings.update({ ...settings.get(), scheme: 'regular', gstin: '03ATDPS6433R1Z5' });
  const mk = (name: string, o: object = {}) =>
    products.create({ name, unit: 'pcs', salePricePaise: 11800, purchasePricePaise: 9000, minStockAlert: 5, gstRate: 18, openingStock: 10, ...o });
  const stockOf = (id: number) => (db.prepare('SELECT current_stock s FROM products WHERE id=?').get(id) as { s: number }).s;
  const count = (t: string) => (db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n;
  return { db, products, settings, billing, mk, stockOf, count };
}

test('bill: totals, snapshot, stock minus, log, gap-free number', () => {
  const { billing, mk, stockOf, db } = setup();
  const a = mk('Parle-G');
  const b = billing.createBill({ items: [{ productId: a.id, qty: 2 }], paymentMode: 'cash' });
  assert.equal(b.totalPaise, 23600);
  assert.equal(b.taxablePaise, 20000);
  assert.equal(b.cgstPaise + b.sgstPaise, 3600);
  assert.equal(b.billNo, `${fyOf()}/0001`);
  assert.equal(stockOf(a.id), 8);
  assert.equal(b.items[0].name, 'Parle-G');
  assert.equal((db.prepare("SELECT COUNT(*) n FROM stock_logs WHERE reason='Sale' AND ref_id=?").get(b.id) as { n: number }).n, 1);
  const b2 = billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'upi' });
  assert.equal(b2.billNo, `${fyOf()}/0002`);
});

test('bill snapshot survives product rename/price change', () => {
  const { billing, products, mk } = setup();
  const a = mk('Old Name');
  const b = billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash' });
  products.update(a.id, { name: 'New Name', unit: 'pcs', salePricePaise: 99999, purchasePricePaise: 0, minStockAlert: 5, gstRate: 5 });
  const again = billing.get(b.id);
  assert.equal(again.items[0].name, 'Old Name');
  assert.equal(again.items[0].pricePaise, 11800);
});

test('rollback: bad product mid-cart leaves no bill, no stock change, no number used', () => {
  const { billing, mk, stockOf, count } = setup();
  const a = mk('A');
  assert.throws(() => billing.createBill({ items: [{ productId: a.id, qty: 1 }, { productId: 9999, qty: 1 }], paymentMode: 'cash' }), /not found/);
  assert.equal(count('bills'), 0);
  assert.equal(stockOf(a.id), 10);
  const ok = billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash' });
  assert.equal(ok.billNo, `${fyOf()}/0001`);
});

test('negative stock: bill saved with warning', () => {
  const { billing, mk, stockOf } = setup();
  const a = mk('Low', { openingStock: 1 });
  const b = billing.createBill({ items: [{ productId: a.id, qty: 3 }], paymentMode: 'cash' });
  assert.deepEqual(b.negativeStock, ['Low']);
  assert.equal(stockOf(a.id), -2);
});

test('fractional qty (loose kg)', () => {
  const { billing, mk, stockOf } = setup();
  const a = mk('Rice', { unit: 'kg', gstRate: 5, salePricePaise: 4000, openingStock: 5 });
  const b = billing.createBill({ items: [{ productId: a.id, qty: 2.5 }], paymentMode: 'cash' });
  assert.equal(b.totalPaise, 10000);
  assert.equal(stockOf(a.id), 2.5);
});

test('composition scheme: no GST on bill', () => {
  const { billing, settings, mk } = setup();
  settings.update({ ...settings.get(), scheme: 'composition' });
  const a = mk('X');
  const b = billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash' });
  assert.equal(b.cgstPaise + b.sgstPaise, 0);
  assert.equal(b.totalPaise, 11800);
  assert.equal(b.items[0].gstRate, 0);
});

test('cancel: stock returns, number kept, double cancel rejected', () => {
  const { billing, mk, stockOf } = setup();
  const a = mk('A');
  const b = billing.createBill({ items: [{ productId: a.id, qty: 4 }], paymentMode: 'cash' });
  assert.equal(stockOf(a.id), 6);
  const c = billing.cancelBill(b.id);
  assert.equal(c.status, 'cancelled');
  assert.equal(c.billNo, b.billNo);
  assert.equal(stockOf(a.id), 10);
  assert.throws(() => billing.cancelBill(b.id), /already cancelled/);
});

test('validation: empty cart, zero qty, bad payment', () => {
  const { billing, mk } = setup();
  const a = mk('A');
  assert.throws(() => billing.createBill({ items: [], paymentMode: 'cash' }), /empty/);
  assert.throws(() => billing.createBill({ items: [{ productId: a.id, qty: 0 }], paymentMode: 'cash' }), /Quantity/);
  assert.throws(() => billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'bitcoin' as never }), /payment/);
});

test('customer block saved; GSTIN uppercased and validated', () => {
  const { billing, mk } = setup();
  const a = mk('A');
  const b = billing.createBill({
    items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash', customerName: 'EK ONKAR INFOTECH',
    customerAddress: 'DORAHA (Punjab)', customerGstin: '03bwwps7192e2zv', customerState: 'Punjab',
  });
  assert.equal(b.customerGstin, '03BWWPS7192E2ZV');
  assert.equal(b.customerAddress, 'DORAHA (Punjab)');
  assert.throws(() => billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash', customerGstin: 'BAD' }), /GSTIN/);
});

test('interstate customer: IGST only, same total; intra-state: CGST+SGST', () => {
  const { billing, settings, mk } = setup();
  settings.update({ ...settings.get(), gstin: '03ATDPS6433R1Z5' });
  const a = mk('A', { salePricePaise: 10000 });
  settings.update({ ...settings.get(), priceInclusive: false });
  const inter = billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash', customerGstin: '07AAAAA0000A1Z4' });
  assert.equal(inter.interstate, true);
  assert.equal(inter.igstPaise, 1800);
  assert.equal(inter.cgstPaise + inter.sgstPaise, 0);
  assert.equal(inter.totalPaise, 11800);
  assert.equal(inter.items[0].igstPaise, 1800);
  const intra = billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash', customerGstin: '03BWWPS7192E2ZV' });
  assert.equal(intra.interstate, false);
  assert.equal(intra.igstPaise, 0);
  assert.equal(intra.cgstPaise, 900);
  assert.equal(billing.list().rows.find((r) => r.id === inter.id)?.interstate, true);
});

test('settings: invoice fields persist, bad print format rejected', () => {
  const { settings } = setup();
  const s = settings.update({ ...settings.get(), pan: 'atdps6433r', bankDetails: 'HDFC 123', terms: 'Subject to Ludhiana', printFormat: 'thermal' });
  assert.equal(s.pan, 'ATDPS6433R');
  assert.equal(s.printFormat, 'thermal');
  assert.throws(() => settings.update({ ...s, printFormat: 'a3' as never }), /print format/);
});

test('settings: shop GSTIN validated', () => {
  const { settings } = setup();
  assert.throws(() => settings.update({ ...settings.get(), gstin: '123' }), /Invalid GSTIN/);
  assert.equal(settings.update({ ...settings.get(), gstin: '03atdps6433r1z5' }).gstin, '03ATDPS6433R1Z5');
});

test('financial year boundary', () => {
  assert.equal(fyOf(new Date(2026, 2, 31)), '2025-26');
  assert.equal(fyOf(new Date(2026, 3, 1)), '2026-27');
});

test('discounts: line % then bill %, applied before GST, stored for reprint', () => {
  const { billing, mk } = setup();
  const a = mk('CPVC Elbow 3/4'); // 118.00 incl. 18% GST
  const b = mk('Teflon Tape');
  // a: 2 x 118 = 236, 10% line -> 212.40, then 5% bill -> 201.78 ; b: 118, 5% bill -> 112.10
  const r = billing.createBill({
    items: [{ productId: a.id, qty: 2, discountPct: 10 }, { productId: b.id, qty: 1 }],
    billDiscountPct: 5, paymentMode: 'cash',
  });
  assert.equal(r.items[0].discountPaise, 23600 - 20178);
  assert.equal(r.items[1].discountPaise, 590);
  assert.equal(r.discountPaise, 3422 + 590);
  assert.equal(r.billDiscountPct, 5);
  // GST is on the discounted value: 201.78 + 112.10 = 313.88 incl. GST
  assert.equal(r.items[0].totalPaise + r.items[1].totalPaise, 31388);
  assert.equal(r.totalPaise, 31400); // rounded to the rupee
  assert.equal(r.taxablePaise + r.cgstPaise + r.sgstPaise, 31388);
});

test('discounts: out-of-range % is rejected', () => {
  const { billing, mk } = setup();
  const a = mk('Angle Valve');
  assert.throws(() => billing.createBill({ items: [{ productId: a.id, qty: 1, discountPct: 120 }], paymentMode: 'cash' }), /between 0 and 100/);
  assert.throws(() => billing.createBill({ items: [{ productId: a.id, qty: 1 }], billDiscountPct: -5, paymentMode: 'cash' }), /between 0 and 100/);
});

// ---- Phase 4: walk-in billing ----
test('mobile: 10 digits stored plain; +91 / 0 / spaces accepted; junk refused', () => {
  const { billing, mk } = setup();
  const a = mk('Tap');
  const bill = (customerPhone: string) => billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash', customerPhone });
  assert.equal(bill('+91 98765-43210').customerPhone, '9876543210');
  assert.equal(bill('09876543210').customerPhone, '9876543210');
  assert.equal(bill('').customerPhone, null);
  assert.throws(() => bill('12345'), /10 digits/);
  assert.throws(() => bill('5876543210'), /10 digits/); // Indian mobiles start 6-9
});

test('settings: name / mobile required only when switched on', () => {
  const { billing, settings, mk } = setup();
  const a = mk('Tap');
  const bill = (o: object = {}) => billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash', ...o });
  assert.equal(settings.get().customerMode, 'simple');
  bill(); // defaults: nothing required
  settings.update({ ...settings.get(), requireName: true, requirePhone: true, customerMode: 'full' });
  assert.throws(() => bill(), /name is required/);
  assert.throws(() => bill({ customerName: 'Ramesh Plumber' }), /mobile number is required/);
  assert.equal(bill({ customerName: 'Ramesh Plumber', customerPhone: '9876543210' }).customerName, 'Ramesh Plumber');
  assert.throws(() => settings.update({ ...settings.get(), customerMode: 'other' as 'full' }), /Invalid customer details/);
});

test('special rate on a bill line: saved on the bill, item price unchanged', () => {
  const { billing, products, mk } = setup();
  const a = mk('Elbow', { salePricePaise: 5000 });
  const b = billing.createBill({ items: [{ productId: a.id, qty: 10, pricePaise: 4200 }], paymentMode: 'cash' });
  assert.equal(b.items[0].pricePaise, 4200);
  assert.equal(products.list().rows[0].salePricePaise, 5000);
  assert.throws(() => billing.createBill({ items: [{ productId: a.id, qty: 1, pricePaise: -1 }], paymentMode: 'cash' }), /Invalid rate/);
});

test('item added on the spot (stock never entered): stays at 0 when sold or cancelled, no warning; counts once stock comes in', () => {
  const { db, billing, mk, stockOf } = setup();
  const a = mk('Steel Sink', { openingStock: 0 });
  const sell = (qty: number) => billing.createBill({ items: [{ productId: a.id, qty }], paymentMode: 'cash' });
  const b1 = sell(3);
  assert.deepEqual(b1.negativeStock, []);
  assert.equal(stockOf(a.id), 0);
  assert.equal(sell(2).items[0].qty, 2);
  assert.equal(stockOf(a.id), 0);

  const purchases = createPurchaseService(db, createSettingsService(db), createStockService(db));
  purchases.create({ supplierName: 'S', invoiceDate: '2026-01-05', items: [{ productId: a.id, qty: 10, costPaise: 100 }] });
  assert.equal(stockOf(a.id), 10); // the earlier sales don't eat into it
  billing.cancelBill(b1.id);
  assert.equal(stockOf(a.id), 10); // that bill took nothing out, so nothing comes back
  const b3 = sell(4);
  assert.equal(stockOf(a.id), 6);
  billing.cancelBill(b3.id);
  assert.equal(stockOf(a.id), 10);
});

test('cancel: the same item on two lines comes back once each', () => {
  const { billing, mk, stockOf } = setup();
  const a = mk('Tap');
  const b = billing.createBill({ items: [{ productId: a.id, qty: 2 }, { productId: a.id, qty: 3 }], paymentMode: 'cash' });
  assert.equal(stockOf(a.id), 5);
  billing.cancelBill(b.id);
  assert.equal(stockOf(a.id), 10);
});

test('migration: never-counted items below zero go to 0; counted ones keep their number', () => {
  const { db, billing, mk, stockOf } = setup();
  const loose = mk('Loose', { openingStock: 0 });
  const counted = mk('Counted', { openingStock: 1 });
  const b = billing.createBill({ items: [{ productId: loose.id, qty: 3 }, { productId: counted.id, qty: 3 }], paymentMode: 'cash' });
  // as an older version left it
  db.prepare('UPDATE products SET current_stock = -3 WHERE id = ?').run(loose.id);
  db.prepare("UPDATE stock_logs SET change_qty = -3 WHERE product_id = ? AND reason = 'Sale'").run(loose.id);
  db.exec(MIGRATIONS[13]);
  assert.equal(stockOf(loose.id), 0);
  assert.equal(stockOf(counted.id), -2);
  billing.cancelBill(b.id);
  assert.equal(stockOf(loose.id), 0);
  assert.equal(stockOf(counted.id), 1);
});

test('first start: setup is asked only while the shop is really empty', () => {
  const fresh = () => { const db = openDb(':memory:'); return { db, settings: createSettingsService(db) }; };
  const a = fresh();
  assert.equal(a.settings.isFresh(), true);
  a.settings.update({ ...a.settings.get(), scheme: 'unregistered', shopName: 'Gupta Hardware' });
  assert.equal(a.settings.isFresh(), false);
  const b = fresh(); // never typed the shop name, but already has an item
  createProductService(b.db).create({ name: 'Tape', unit: 'pcs', salePricePaise: 2000, purchasePricePaise: 0, minStockAlert: 5, gstRate: 0, openingStock: 0 });
  assert.equal(b.settings.isFresh(), false);
});
