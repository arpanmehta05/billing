import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db/connection.ts';
import { createBillingService } from './services/billing.service.ts';
import { createProductService } from './services/product.service.ts';
import { createPurchaseService } from './services/purchase.service.ts';
import { createReportService } from './services/report.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

const month = new Date().toLocaleDateString('sv-SE').slice(0, 7);

function setup() {
  const db = openDb(':memory:');
  const products = createProductService(db);
  const settings = createSettingsService(db);
  const stock = createStockService(db);
  const billing = createBillingService(db, settings, stock);
  const purchase = createPurchaseService(db, settings, stock);
  const report = createReportService(db);
  settings.update({ ...settings.get(), scheme: 'regular', gstin: '03ATDPS6433R1Z5', priceInclusive: false });
  const mk = (name: string, o: object = {}) =>
    products.create({ name, unit: 'pcs', salePricePaise: 10000, purchasePricePaise: 0, minStockAlert: 1, gstRate: 18, openingStock: 10, ...o });
  const stockOf = (id: number) => (db.prepare('SELECT current_stock s FROM products WHERE id=?').get(id) as { s: number }).s;
  const count = (t: string) => (db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n;
  return { db, products, settings, billing, purchase, report, mk, stockOf, count };
}

test('purchase: stock up, logged, last cost saved, GST split', () => {
  const { purchase, mk, stockOf, db, products } = setup();
  const a = mk('A');
  const p = purchase.create({ supplierName: 'Delhi Wholesale', supplierGstin: '03BWWPS7192E2ZV', invoiceNo: 'S-77',
    items: [{ productId: a.id, qty: 5, costPaise: 5000 }] });
  assert.equal(p.taxablePaise, 25000);
  assert.equal(p.cgstPaise, 2250);
  assert.equal(p.sgstPaise, 2250);
  assert.equal(p.totalPaise, 29500);
  assert.equal(stockOf(a.id), 15);
  assert.equal(products.list().rows[0].purchasePricePaise, 5000);
  assert.equal((db.prepare("SELECT COUNT(*) n FROM stock_logs WHERE reason='Purchase' AND ref_id=?").get(p.id) as { n: number }).n, 1);
});

test('purchase: interstate supplier gives IGST only', () => {
  const { purchase, mk } = setup();
  const a = mk('A');
  const p = purchase.create({ supplierName: 'Mumbai Co', supplierGstin: '27AAAAA0000A1Z2', items: [{ productId: a.id, qty: 1, costPaise: 10000 }] });
  assert.equal(p.interstate, true);
  assert.equal(p.igstPaise, 1800);
  assert.equal(p.cgstPaise + p.sgstPaise, 0);
});

test('purchase: composition shop pays no separate tax', () => {
  const { purchase, settings, mk } = setup();
  settings.update({ ...settings.get(), scheme: 'composition' });
  const a = mk('A');
  const p = purchase.create({ supplierName: 'X', items: [{ productId: a.id, qty: 2, costPaise: 5000 }] });
  assert.equal(p.totalPaise, 10000);
  assert.equal(p.cgstPaise + p.sgstPaise + p.igstPaise, 0);
});

test('purchase: rollback on bad item, validation errors', () => {
  const { purchase, mk, stockOf, count } = setup();
  const a = mk('A');
  assert.throws(() => purchase.create({ supplierName: 'S', items: [{ productId: a.id, qty: 1, costPaise: 100 }, { productId: 999, qty: 1, costPaise: 100 }] }), /not found/);
  assert.equal(count('purchases'), 0);
  assert.equal(stockOf(a.id), 10);
  assert.throws(() => purchase.create({ supplierName: ' ', items: [{ productId: a.id, qty: 1, costPaise: 1 }] }), /Supplier/);
  assert.throws(() => purchase.create({ supplierName: 'S', items: [] }), /at least one/);
  assert.throws(() => purchase.create({ supplierName: 'S', items: [{ productId: a.id, qty: 0, costPaise: 1 }] }), /Quantity/);
  assert.throws(() => purchase.create({ supplierName: 'S', supplierGstin: 'BAD', items: [{ productId: a.id, qty: 1, costPaise: 1 }] }), /GSTIN/);
  assert.throws(() => purchase.create({ supplierName: 'S', invoiceDate: '15-11-2026', items: [{ productId: a.id, qty: 1, costPaise: 1 }] }), /date/);
});

test('GST summary: output vs input, groups by rate, ignores cancelled', () => {
  const { purchase, billing, report, mk } = setup();
  const a = mk('A18');
  const b = mk('B5', { gstRate: 5 });
  purchase.create({ supplierName: 'S', items: [{ productId: a.id, qty: 10, costPaise: 5000 }] }); // taxable 50000, cgst 4500
  billing.createBill({ items: [{ productId: a.id, qty: 2 }], paymentMode: 'cash' }); // taxable 20000, cgst 1800
  billing.createBill({ items: [{ productId: b.id, qty: 1 }], paymentMode: 'cash' }); // 5%: taxable 10000, tax 500
  const gone = billing.createBill({ items: [{ productId: a.id, qty: 9 }], paymentMode: 'cash' });
  billing.cancelBill(gone.id);

  const s = report.gstSummary(month);
  assert.equal(s.sales.docCount, 2);
  assert.deepEqual(s.sales.rows.map((r) => r.gstRate), [5, 18]);
  assert.equal(s.sales.rows[1].taxablePaise, 20000);
  assert.equal(s.sales.rows[1].cgstPaise, 1800);
  assert.equal(s.sales.totals.taxablePaise, 30000);
  assert.equal(s.purchases.totals.cgstPaise, 4500);
  assert.equal(s.net.cgstPaise, 1800 + 250 - 4500);
  assert.equal(s.net.totalPaise, s.net.cgstPaise + s.net.sgstPaise + s.net.igstPaise);
  assert.throws(() => report.gstSummary('Nov-2026'), /YYYY-MM/);
  assert.equal(report.gstSummary('1999-01').sales.docCount, 0);
});

test('stock valuation: at cost, negative stock = zero', () => {
  const { report, mk, products } = setup();
  const a = mk('A', { openingStock: 10 });
  const b = mk('B', { openingStock: 0 });
  products.update(a.id, { name: 'A', unit: 'pcs', salePricePaise: 10000, purchasePricePaise: 5000, minStockAlert: 1, gstRate: 18 });
  products.update(b.id, { name: 'B', unit: 'pcs', salePricePaise: 2000, purchasePricePaise: 1000, minStockAlert: 1, gstRate: 18 });
  const v = report.stockValuation();
  assert.equal(v.rows.find((r) => r.name === 'A')?.valuePaise, 50000);
  assert.equal(v.totalCostValuePaise, 50000);
  assert.equal(v.totalSaleValuePaise, 100000);
});

test('CSV registers: header, quoting, rupees, cancelled flag, date filter', () => {
  const { billing, purchase, report, mk } = setup();
  const a = mk('A');
  purchase.create({ supplierName: 'Sharma, "Raj" & Sons', invoiceNo: 'P1', items: [{ productId: a.id, qty: 1, costPaise: 10000 }] });
  const bill = billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash', customerName: 'Gupta, Ji' });
  billing.cancelBill(bill.id);

  const sales = report.salesRegisterCsv();
  assert.ok(sales.startsWith('﻿Bill No,Date,Customer'));
  assert.ok(sales.includes('"Gupta, Ji"'));
  assert.ok(sales.includes(',118.00,') && sales.includes(',cancelled'));
  const pur = report.purchaseRegisterCsv();
  assert.ok(pur.includes('"Sharma, ""Raj"" & Sons"'));
  assert.ok(pur.includes(',118.00'));
  assert.equal(report.salesRegisterCsv({ dateFrom: '2999-01-01' }).trim().split('\n').length, 1);
});

// ---- Phase 3: expiry ----
const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };

test('expiry: purchase sets it; fresh lot never hides the older date while old stock remains', () => {
  const { purchase, products, mk, db } = setup();
  const solvent = mk('Solvent Cement', { size: '100 ml', openingStock: 0 });
  const exp = () => (db.prepare('SELECT expiry_date e FROM products WHERE id=?').get(solvent.id) as { e: string | null }).e;
  const buy = (expiryDate: string | null, qty = 10) =>
    purchase.create({ supplierName: 'S', items: [{ productId: solvent.id, qty, costPaise: 3000, expiryDate }] });
  buy('2027-06-30');
  assert.equal(exp(), '2027-06-30');
  buy('2027-12-31');                       // old stock still on the shelf: keep the earlier date
  assert.equal(exp(), '2027-06-30');
  buy('2027-03-31');                       // an earlier lot: its date wins
  assert.equal(exp(), '2027-03-31');
  buy(null);                               // no date on this bill: unchanged
  assert.equal(exp(), '2027-03-31');
  db.prepare('UPDATE products SET current_stock = 0 WHERE id = ?').run(solvent.id); // all sold
  const p = buy('2028-01-31');             // old stock gone: the new lot's date replaces it
  assert.equal(exp(), '2028-01-31');
  assert.equal(purchase.get(p.id).items[0].expiryDate, '2028-01-31');
  assert.throws(() => buy('31/01/2028'), /Invalid expiry date/);
  assert.throws(() => products.create({ name: 'X', unit: 'pcs', salePricePaise: 1, purchasePricePaise: 0, minStockAlert: 0, gstRate: 0, expiryDate: '2027-02-30' }), /Invalid expiry date/);
});

test('expiry: "expiring" filter lists expired and within 30 days, soonest first; pipes without a date never show', () => {
  const { products, mk } = setup();
  mk('Putty', { expiryDate: plusDays(20) });
  mk('Primer', { expiryDate: plusDays(-3) });
  mk('Paint', { expiryDate: plusDays(90) });
  mk('PVC Pipe');
  assert.deepEqual(products.list({ expiring: true }).rows.map((r) => r.name), ['Primer', 'Putty']);
  assert.equal(products.list({ search: 'paint' }).rows[0].expiryDate, plusDays(90));
});
