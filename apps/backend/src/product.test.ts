// Phase 1: item search + duplicate names. Runs under Electron's Node like the other backend tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db/connection.ts';
import { createBillingService } from './services/billing.service.ts';
import { createProductService } from './services/product.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

function setup() {
  const db = openDb(':memory:');
  const products = createProductService(db);
  const billing = createBillingService(db, createSettingsService(db), createStockService(db));
  const mk = (name: string, o: object = {}) =>
    products.create({ name, unit: 'pcs', salePricePaise: 5000, purchasePricePaise: 4000, minStockAlert: 5, gstRate: 18, openingStock: 50, ...o });
  const names = (search: string, o: object = {}) => products.list({ search, ...o }).rows.map((r) => r.name);
  return { products, billing, mk, names };
}

test('search: words in any order, inch marks ignored', () => {
  const { mk, names } = setup();
  mk('CPVC Elbow 3/4"'); mk('CPVC Elbow 1/2"'); mk('UPVC Pipe 3/4"');
  assert.deepEqual(names('cpvc 3/4'), ['CPVC Elbow 3/4"']);
  assert.deepEqual(names('3/4 elbow'), ['CPVC Elbow 3/4"']);
  assert.deepEqual(names('3/4').sort(), ['CPVC Elbow 3/4"', 'UPVC Pipe 3/4"']);
});

test('search: local words find the English item, and the start of a word is enough', () => {
  const { mk, names } = setup();
  mk('CPVC Elbow 3/4'); mk('Bib Tap Brass'); mk('White Cement 5kg'); mk('Garden Hose 1/2'); mk('Wall Putty 40kg');
  assert.deepEqual(names('kohni'), ['CPVC Elbow 3/4']);
  assert.deepEqual(names('koh 3/4'), ['CPVC Elbow 3/4']);
  assert.deepEqual(names('tonti'), ['Bib Tap Brass']);
  assert.deepEqual(names('safed simit'), ['White Cement 5kg']);
  assert.deepEqual(names('nali'), ['Garden Hose 1/2']);
  assert.deepEqual(names('putti'), ['Wall Putty 40kg']);
});

test('search: a local word finds only the whole English word ("tonti" = tap, not "Tape")', () => {
  const { mk, names } = setup();
  mk('Bib Tap Brass'); mk('Teflon Tape');
  assert.deepEqual(names('tonti'), ['Bib Tap Brass']);
  assert.deepEqual(names('tap').sort(), ['Bib Tap Brass', 'Teflon Tape']); // typed "tap" may be the start of "tape"
});

test('search: matches word starts, not the middle of words', () => {
  const { mk, names } = setup();
  mk('Ball Valve 1/2'); mk('Ball Valve 11/2'); mk('Elbow'); mk('Rainbow Paint');
  assert.deepEqual(names('valve 1/2'), ['Ball Valve 1/2']); // "1/2" must not hit "11/2"
  assert.deepEqual(names('bow'), []); // middle of "elbow" / "rainbow" is not a match
});

test('search: item aliases are searchable', () => {
  const { mk, names, products } = setup();
  const p = mk('Ashirvad Ball Valve', { aliases: 'Tanki Valve,  stop cock ' });
  assert.equal(products.list({ search: 'ashirvad' }).rows[0].aliases, 'tanki valve, stop cock');
  assert.deepEqual(names('stop cock'), ['Ashirvad Ball Valve']);
  assert.equal(p.soldCount, 0);
});

test('search: best sellers first; empty search with sort=popular too', () => {
  const { mk, names, billing, products } = setup();
  const a = mk('CPVC Elbow 1/2'); const b = mk('CPVC Elbow 3/4'); mk('CPVC Elbow 1');
  for (let i = 0; i < 3; i++) billing.createBill({ items: [{ productId: b.id, qty: 1 }], paymentMode: 'cash' });
  billing.createBill({ items: [{ productId: a.id, qty: 1 }], paymentMode: 'cash' });
  assert.deepEqual(names('elbow'), ['CPVC Elbow 3/4', 'CPVC Elbow 1/2', 'CPVC Elbow 1']);
  assert.equal(products.list({ sort: 'popular' }).rows[0].name, 'CPVC Elbow 3/4');
  assert.equal(products.list({ sort: 'popular' }).rows[0].soldCount, 3);
  // cancelled bills don't count
  const c = billing.createBill({ items: [{ productId: a.id, qty: 1 }, { productId: a.id, qty: 1 }, { productId: a.id, qty: 1 }], paymentMode: 'cash' });
  billing.cancelBill(c.id);
  assert.equal(names('elbow')[0], 'CPVC Elbow 3/4');
});

test('duplicate item names are blocked (case, quotes, spaces ignored); editing itself is fine', () => {
  const { mk, products } = setup();
  const p = mk('CPVC Elbow 3/4"');
  assert.throws(() => mk('cpvc  elbow 3/4'), /already exists/);
  assert.doesNotThrow(() => products.update(p.id, { name: 'CPVC Elbow 3/4"', unit: 'pcs', salePricePaise: 6000, purchasePricePaise: 4000, minStockAlert: 5, gstRate: 18 }));
  const q = mk('CPVC Elbow 1/2"');
  assert.throws(() => products.update(q.id, { name: 'CPVC ELBOW 3/4', unit: 'pcs', salePricePaise: 6000, purchasePricePaise: 4000, minStockAlert: 5, gstRate: 18 }), /already exists/);
  // a deleted item frees its name
  products.softDelete(p.id);
  assert.doesNotThrow(() => mk('CPVC Elbow 3/4"'));
});

test('a typed % or _ is literal, not a wildcard', () => {
  const { mk, names } = setup();
  mk('Primer 4L'); mk('Paint 100% Acrylic');
  assert.deepEqual(names('100%'), ['Paint 100% Acrylic']);
  assert.deepEqual(names('10%'), []); // as a wildcard, % would match "100%"
});

// ---- Phase 2: size, category, units, import ----

test('size: same name in many sizes is fine; name + size twice is blocked, also when size was typed into the name', () => {
  const { products, mk } = setup();
  mk('CPVC Elbow', { size: '1/2"', category: 'fittings' });
  mk('CPVC Elbow', { size: '3/4"', category: 'fittings' });
  assert.throws(() => mk('cpvc  elbow', { size: '3/4"' }), /already exists/);
  assert.throws(() => mk('CPVC Elbow 3/4'), /already exists/);
  const rows = products.list({ search: 'elbow' }).rows;
  assert.deepEqual(rows.map((r) => r.size), ['1/2"', '3/4"']);
  assert.equal(rows[0].category, 'fittings');
});

test('size: search finds it, and bills print name + size', () => {
  const { products, billing, mk } = setup();
  const p = mk('Ball Valve', { size: '1"' });
  mk('Ball Valve', { size: '1/2"' });
  assert.deepEqual(products.list({ search: 'valve 1/2' }).rows.map((r) => r.size), ['1/2"']);
  const b = billing.createBill({ items: [{ productId: p.id, qty: 2 }], paymentMode: 'cash' });
  assert.equal(billing.get(b.id).items[0].name, 'Ball Valve 1"');
});

test('category: filter, uncategorised, and bad values refused', () => {
  const { products, mk } = setup();
  mk('PVC Pipe', { category: 'pipes', unit: 'mtr' });
  mk('Wall Putty', { category: 'putty', unit: 'bag' });
  mk('Misc thing');
  const names = (category: string) => products.list({ category: category as 'pipes' }).rows.map((r) => r.name);
  assert.deepEqual(names('pipes'), ['PVC Pipe']);
  assert.deepEqual(names('none'), ['Misc thing']);
  assert.throws(() => mk('X', { category: 'cars' }), /Invalid category/);
  assert.throws(() => mk('Y', { unit: 'bucket' }), /Invalid unit/);
  assert.equal(products.list({ search: 'pvc pipe' }).rows[0].unit, 'mtr');
});

test('import: good rows go in, bad and duplicate rows are skipped with their line number', () => {
  const { products, mk } = setup();
  mk('Teflon Tape');
  const base = { unit: 'pcs' as const, salePricePaise: 1000, purchasePricePaise: 800, minStockAlert: 2, gstRate: 18 as const };
  const r = products.importMany([
    { rowNo: 2, input: { ...base, name: 'CPVC Tee', size: '1/2"', openingStock: 40 } },
    { rowNo: 3, input: { ...base, name: 'teflon tape' } },
    { rowNo: 4, input: { ...base, name: '' } },
    { rowNo: 5, input: { ...base, name: 'CPVC Tee', size: '3/4"', gstRate: 7 as 18 } },
  ]);
  assert.equal(r.added, 1);
  assert.deepEqual(r.skipped.map((s) => s.row), [3, 4, 5]);
  assert.match(r.skipped[0].reason, /already exists/);
  assert.equal(products.list({ search: 'tee' }).rows[0].currentStock, 40);
});
