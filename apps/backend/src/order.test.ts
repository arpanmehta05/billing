// "To order" list, and supplier goods entered as an amount
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db/connection.ts';
import { createBillingService } from './services/billing.service.ts';
import { createOrderService } from './services/order.service.ts';
import { createProductService } from './services/product.service.ts';
import { createReportService } from './services/report.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';
import { createSupplierService } from './services/supplier.service.ts';
import { whatsappUrl } from './share.ts';

function setup() {
  const db = openDb(':memory:');
  const stock = createStockService(db);
  const products = createProductService(db);
  const mk = (name: string, openingStock = 0) => products.create({ name, unit: 'pcs', salePricePaise: 5000, purchasePricePaise: 4000, minStockAlert: 5, gstRate: 18, openingStock });
  return { db, products, mk, orders: createOrderService(db, stock), suppliers: createSupplierService(db), billing: createBillingService(db, createSettingsService(db), stock) };
}

test('order list: suggests what is really low, not items whose stock was never entered', () => {
  const { mk, orders, billing } = setup();
  const tap = mk('Bib Tap', 8);
  mk('Pipe', 50);
  mk('Never counted');
  assert.deepEqual(orders.list().low, []);
  billing.createBill({ items: [{ productId: tap.id, qty: 6 }], paymentMode: 'cash' });
  const low = orders.list().low;
  assert.deepEqual(low, [{ productId: tap.id, name: 'Bib Tap', unit: 'pcs', currentStock: 2, qty: 8 }]);
  assert.deepEqual(orders.add({ productId: tap.id, qty: low[0].qty }).low, []); // on the list now
});

test('order list: typed names, no doubles, quantity optional, "aa gaya" raises stock once', () => {
  const { products, mk, orders } = setup();
  const sink = mk('Steel Sink');
  orders.add({ productId: sink.id });
  orders.add({ productId: sink.id });
  orders.add({ name: '  White  cement ' });
  const l = orders.add({ name: 'white cement' });
  assert.deepEqual(l.items.map((i) => [i.name, i.qty, i.currentStock]), [['Steel Sink', null, 0], ['White cement', null, null]]);
  assert.throws(() => orders.add({ name: ' ' }), /required/);
  const [a, b] = l.items;
  assert.equal(orders.setQty({ id: a.id, qty: 4 }).items[0].qty, 4);
  assert.throws(() => orders.arrived({ id: a.id, qty: null }), /Quantity/);
  assert.equal(orders.arrived({ id: a.id, qty: 3 }).items.length, 1); // fewer came than ordered
  assert.equal(products.list({ search: 'sink' }).rows[0].currentStock, 3);
  assert.throws(() => orders.arrived({ id: a.id, qty: 3 }), /no longer/);
  assert.equal(orders.arrived({ id: b.id }).items.length, 0);
  assert.equal(products.list({ search: 'cement' }).total, 0);
});

test('supplier like udhaar: old balance + saman liya - paise diye; a wrong entry can be undone; GST report untouched', () => {
  const { db, suppliers } = setup();
  const s = suppliers.create({ name: 'Sharma Pipes', phone: '9876543210', openingBalancePaise: 500000 });
  assert.equal(suppliers.addGoods({ supplierId: s.id, amountPaise: 200000, note: 'bill 245' }).balancePaise, 700000);
  suppliers.addGoods({ supplierId: s.id, amountPaise: 100 });
  assert.equal(suppliers.addPayment({ supplierId: s.id, amountPaise: 300000, mode: 'cash' }).balancePaise, 400100);
  const l = suppliers.ledger(s.id);
  assert.deepEqual(l.entries.map((e) => [e.kind, e.balancePaise]), [['opening', 500000], ['goods', 700000], ['goods', 700100], ['payment', 400100]]);
  assert.equal(suppliers.cancelGoods(l.entries[2].id).balancePaise, 400000);
  assert.throws(() => suppliers.cancelGoods(l.entries[2].id), /already cancelled/);
  assert.equal(suppliers.ledger(s.id).entries.at(-1)!.balancePaise, 400000);
  assert.equal(suppliers.list().totalDuePaise, 400000);
  for (const amountPaise of [0, -5, 1.5]) assert.throws(() => suppliers.addGoods({ supplierId: s.id, amountPaise }), /amount/);
  const month = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  assert.equal(createReportService(db).gstSummary(month).purchases.docCount, 0);
});

test('whatsapp link carries the order text, safely encoded', () => {
  assert.equal(whatsappUrl('9876543210', true, '1. Tap & "pipe"\n#2'), 'whatsapp://send?phone=919876543210&text=1.%20Tap%20%26%20%22pipe%22%0A%232');
  assert.equal(whatsappUrl(null, false, 'a b'), 'https://web.whatsapp.com/send?text=a%20b');
});
