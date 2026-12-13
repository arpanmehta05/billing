// Phase 7: GST registration
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayIso } from '@bill/shared';
import { openDb } from './db/connection.ts';
import { createBillingService, fyOf } from './services/billing.service.ts';
import { createProductService } from './services/product.service.ts';
import { createReportService } from './services/report.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

const GSTIN = '03ATDPS6433R1Z5';
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE'); };

function setup() {
  const db = openDb(':memory:');
  const products = createProductService(db);
  const settings = createSettingsService(db);
  const billing = createBillingService(db, settings, createStockService(db));
  const tap = products.create({ name: 'Tap', unit: 'pcs', salePricePaise: 11800, purchasePricePaise: 9000, minStockAlert: 0, gstRate: 18, hsn: '8481', openingStock: 50 });
  const sell = () => billing.createBill({ items: [{ productId: tap.id, qty: 1 }], paymentMode: 'cash' });
  return { db, products, settings, billing, sell };
}

test('new shop starts "not registered": Bill of Supply, no GST, no GSTIN on the bill', () => {
  const { settings, sell } = setup();
  assert.equal(settings.get().scheme, 'unregistered');
  const b = sell();
  assert.equal(b.scheme, 'unregistered');
  assert.equal(b.shopGstin, null);
  assert.equal(b.cgstPaise + b.sgstPaise + b.igstPaise, 0);
  assert.equal(b.totalPaise, 11800);
});

test('GST scheme needs a GSTIN with the right check digit', () => {
  const { settings } = setup();
  assert.throws(() => settings.update({ ...settings.get(), scheme: 'regular' }), /Enter your GSTIN/);
  assert.throws(() => settings.update({ ...settings.get(), scheme: 'regular', gstin: '03ATDPS6433R1Z6' }), /mistyped/);
  assert.throws(() => settings.update({ ...settings.get(), scheme: 'composition', gstin: '03ATDPS6433R1ZX' }), /mistyped/);
  assert.equal(settings.update({ ...settings.get(), scheme: 'regular', gstin: GSTIN }).scheme, 'regular');
  // GSTIN can be typed in early while still "not registered"
  assert.equal(settings.update({ ...settings.get(), scheme: 'unregistered', gstin: GSTIN }).gstin, GSTIN);
});

test('registering never changes old bills; "GST from" a later date keeps today\'s bills without GST', () => {
  const { settings, billing, sell } = setup();
  const old = sell();
  settings.update({ ...settings.get(), scheme: 'regular', gstin: GSTIN, gstFrom: tomorrow() });
  const stillOld = sell();
  assert.equal(stillOld.scheme, 'unregistered');
  assert.equal(stillOld.cgstPaise, 0);
  settings.update({ ...settings.get(), gstFrom: todayIso() });
  const gst = sell();
  assert.equal(gst.scheme, 'regular');
  assert.equal(gst.shopGstin, GSTIN);
  assert.equal(gst.cgstPaise + gst.sgstPaise, 1800); // 118 incl. 18%
  assert.equal(gst.totalPaise, 11800);
  const again = billing.get(old.id);
  assert.equal(again.scheme, 'unregistered');
  assert.equal(again.shopGstin, null);
});

test('composition: GSTIN printed, no GST charged', () => {
  const { settings, sell } = setup();
  settings.update({ ...settings.get(), scheme: 'composition', gstin: GSTIN });
  const b = sell();
  assert.equal(b.scheme, 'composition');
  assert.equal(b.shopGstin, GSTIN);
  assert.equal(b.cgstPaise + b.sgstPaise + b.igstPaise, 0);
});

test('bill prefix starts its own gap-free series, max 3 characters', () => {
  const { settings, sell } = setup();
  assert.equal(sell().billNo, `${fyOf()}/0001`);
  assert.equal(sell().billNo, `${fyOf()}/0002`);
  assert.throws(() => settings.update({ ...settings.get(), billPrefix: 'GSTX' }), /prefix/);
  settings.update({ ...settings.get(), scheme: 'regular', gstin: GSTIN, billPrefix: 'gst' });
  const g = sell();
  assert.equal(g.billNo, `GST/${fyOf()}/0001`);
  assert.ok(g.billNo.length <= 16, 'GST rules: invoice number max 16 characters');
  assert.equal(sell().billNo, `GST/${fyOf()}/0002`);
});

test('GST return summary counts only bills made under regular GST', () => {
  const { db, settings, sell } = setup();
  sell(); // before registration: not in GSTR-1
  settings.update({ ...settings.get(), scheme: 'regular', gstin: GSTIN });
  sell();
  const s = createReportService(db).gstSummary(todayIso().slice(0, 7));
  assert.equal(s.sales.docCount, 1);
  assert.equal(s.sales.totals.taxablePaise, 10000);
});

test('GST readiness: items without HSN or with 0% GST', () => {
  const { products } = setup();
  products.create({ name: 'Cement', unit: 'bag', salePricePaise: 40000, purchasePricePaise: 35000, minStockAlert: 0, gstRate: 0, hsn: '2523' });
  products.create({ name: 'Brush', unit: 'pcs', salePricePaise: 5000, purchasePricePaise: 3000, minStockAlert: 0, gstRate: 18 });
  assert.deepEqual(products.taxCheck(), { total: 3, noHsn: 1, zeroGst: 1 });
  assert.deepEqual(products.list({ missingTax: true }).rows.map((p) => p.name).sort(), ['Brush', 'Cement']);
});
