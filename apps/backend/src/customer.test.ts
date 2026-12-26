// Phase 5: customers + udhaar khata
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayIso } from '@bill/shared';
import { openDb } from './db/connection.ts';
import { createBillingService } from './services/billing.service.ts';
import { createCustomerService } from './services/customer.service.ts';
import { createProductService } from './services/product.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

function setup() {
  const db = openDb(':memory:');
  const products = createProductService(db);
  const settings = createSettingsService(db);
  const billing = createBillingService(db, settings, createStockService(db));
  const customers = createCustomerService(db);
  // inclusive prices, no GST maths in the way: a 1000 item = 1000 on the bill
  settings.update({ ...settings.get(), scheme: 'unregistered', priceInclusive: true });
  const item = products.create({ name: 'Cement', unit: 'bag', salePricePaise: 40000, purchasePricePaise: 35000, minStockAlert: 0, gstRate: 0, openingStock: 100 });
  const sell = (qty: number, o: object = {}) => billing.createBill({ items: [{ productId: item.id, qty }], paymentMode: 'credit', ...o });
  return { db, billing, customers, sell, item };
}
const RAMESH = { customerName: 'Ramesh Contractor', customerPhone: '98765 43210' };

test('udhaar needs name + mobile; first udhaar bill saves the customer, next ones find them by mobile', () => {
  const { customers, sell } = setup();
  assert.throws(() => sell(1), /name and mobile/);
  assert.throws(() => sell(1, { customerName: 'Ramesh' }), /name and mobile/);
  const b1 = sell(2, RAMESH);                                   // 800
  const b2 = sell(1, { customerName: 'ramesh', customerPhone: '+919876543210' }); // 400, same person
  assert.equal(b1.customerId, b2.customerId);
  const c = customers.get(b1.customerId!);
  assert.equal(c.name, 'Ramesh Contractor');
  assert.equal(c.phone, '9876543210');
  assert.equal(c.balancePaise, 120000);
  assert.equal(customers.list({ dueOnly: true }).totalDuePaise, 120000);
});

test('cash bills with name + mobile also save the customer (for suggestions) but add no udhaar', () => {
  const { billing, customers, item } = setup();
  const b = billing.createBill({ items: [{ productId: item.id, qty: 1 }], paymentMode: 'cash', ...RAMESH });
  assert.equal(customers.get(b.customerId!).balancePaise, 0);
  const walkIn = billing.createBill({ items: [{ productId: item.id, qty: 1 }], paymentMode: 'cash', customerName: 'Walk-in' });
  assert.equal(walkIn.customerId, null); // no mobile: not saved
  assert.deepEqual(customers.list({ search: 'ram' }).rows.map((r) => r.name), ['Ramesh Contractor']);
  assert.deepEqual(customers.list({ search: '43210' }).rows.map((r) => r.name), ['Ramesh Contractor']);
  assert.deepEqual(customers.list({ dueOnly: true }).rows, []);
});

test('payment mila: part, then full; cancelling a bill or a payment fixes the balance; khata runs in order', () => {
  const { billing, customers, sell } = setup();
  const b1 = sell(5, RAMESH);                                    // 2000
  const id = b1.customerId!;
  sell(2, RAMESH);                                               // 800 -> 2800
  customers.addPayment({ customerId: id, amountPaise: 100000, mode: 'cash' });
  assert.equal(customers.get(id).balancePaise, 180000);
  const wrong = customers.addPayment({ customerId: id, amountPaise: 50000, mode: 'upi', note: 'typo' });
  assert.equal(wrong.balancePaise, 130000);
  const pid = customers.ledger(id).entries.filter((e) => e.kind === 'payment').pop()!.id;
  assert.equal(customers.cancelPayment(pid).balancePaise, 180000);
  assert.throws(() => customers.cancelPayment(pid), /already cancelled/);
  billing.cancelBill(b1.id);                                     // 2000 bill gone
  assert.equal(customers.get(id).balancePaise, -20000);          // paid 1000 for an 800 bill: 200 advance
  const k = customers.ledger(id);
  assert.deepEqual(k.entries.map((e) => [e.kind, e.cancelled, e.balancePaise]),
    [['bill', true, 0], ['bill', false, 80000], ['payment', false, -20000], ['payment', true, -20000]]);
  assert.throws(() => customers.addPayment({ customerId: id, amountPaise: 0, mode: 'cash' }), /amount/);
  assert.throws(() => customers.addPayment({ customerId: id, amountPaise: 100, mode: 'card' as 'cash' }), /mode/);
  assert.throws(() => customers.addPayment({ customerId: id, amountPaise: 100, mode: 'cash', paidOn: '2999-01-01' }), /future/);
});

test('opening balance from the old diary counts; oldest due follows first-in first-out', () => {
  const { db, customers, sell } = setup();
  const c = customers.create({ name: 'Sharma Ji', phone: '9811122233', openingBalancePaise: 50000 });
  assert.equal(c.balancePaise, 50000);
  assert.equal(c.oldestDue, null);                               // only diary balance: no bill date
  const b1 = sell(1, { customerId: c.id });                      // 400
  const b2 = sell(1, { customerId: c.id });                      // 400
  db.prepare("UPDATE bills SET bill_date = '2026-01-05' WHERE id = ?").run(b1.id);
  db.prepare("UPDATE bills SET bill_date = '2026-02-10' WHERE id = ?").run(b2.id);
  customers.addPayment({ customerId: c.id, amountPaise: 50000, mode: 'cash' });  // clears the diary
  assert.equal(customers.get(c.id).oldestDue, '2026-01-05');
  customers.addPayment({ customerId: c.id, amountPaise: 40000, mode: 'upi' });   // clears the Jan bill
  assert.equal(customers.get(c.id).oldestDue, '2026-02-10');
  assert.equal(customers.get(c.id).lastPaymentOn, todayIso());
  assert.equal(customers.ledger(c.id).entries[0].kind, 'opening');
});

test('customers: mobile must be unique and valid; sort by balance', () => {
  const { customers, sell } = setup();
  customers.create({ name: 'A', phone: '9000000001' });
  assert.throws(() => customers.create({ name: 'B', phone: '+91 90000 00001' }), /already belongs to A/);
  assert.throws(() => customers.create({ name: 'C', phone: '123' }), /10 digits/);
  assert.throws(() => customers.create({ name: ' ' }), /name is required/);
  sell(1, { customerName: 'Small', customerPhone: '9000000002' });
  sell(3, { customerName: 'Big', customerPhone: '9000000003' });
  assert.deepEqual(customers.list({ dueOnly: true, sort: 'balance' }).rows.map((r) => r.name), ['Big', 'Small']);
  assert.equal(customers.list({ dueOnly: true }).dueCount, 2);
});

test('khata shows what was in each udhaar bill, and the lines add up to the bill total', () => {
  const { db, billing, customers, sell, item } = setup();
  const settings = createSettingsService(db);
  const tap = createProductService(db).create({ name: 'Tap', unit: 'pcs', salePricePaise: 9999, purchasePricePaise: 5000, minStockAlert: 0, gstRate: 18, openingStock: 10 });
  const id = sell(2, RAMESH).customerId!;
  sell(1, { ...RAMESH, paymentMode: 'cash' }); // a cash bill is not in the khata
  const mixed = [{ productId: item.id, qty: 1.5, discountPct: 10 }, { productId: tap.id, qty: 3 }];
  billing.createBill({ items: mixed, paymentMode: 'credit', billDiscountPct: 5, ...RAMESH });
  settings.update({ ...settings.get(), scheme: 'regular', gstin: '27AAPFU0939F1ZV', priceInclusive: false });
  billing.createBill({ items: mixed, paymentMode: 'credit', ...RAMESH });
  customers.addPayment({ customerId: id, amountPaise: 100, mode: 'cash' });

  const e = customers.ledger(id).entries;
  assert.deepEqual(e.map((x) => x.bill?.items.length), [1, 2, 2, undefined]);
  assert.deepEqual(e[0].bill, { items: [{ name: 'Cement', qty: 2, unit: 'bag', pricePaise: 40000, amountPaise: 80000 }], discountPaise: 0, taxPaise: 0, roundOffPaise: 0 });
  for (const x of e.slice(0, 3)) {
    const b = x.bill!;
    assert.equal(b.items.reduce((s, i) => s + i.amountPaise, 0) - b.discountPaise + b.taxPaise + b.roundOffPaise, x.debitPaise);
  }
  assert.equal(e[1].bill!.taxPaise, 0); // prices include GST: nothing added on top
  const last = billing.get(e[2].id);
  assert.equal(e[2].bill!.taxPaise, last.cgstPaise + last.sgstPaise);
  assert.ok(e[2].bill!.taxPaise > 0);
});
