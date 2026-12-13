import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcLine, calcBill, isInterstate } from './gst.ts';
import { rupeesInWords } from './words.ts';

test('inclusive 18%: 118 rupees', () => {
  assert.deepEqual(calcLine({ qty: 1, pricePaise: 11800, gstRate: 18 }), {
    taxablePaise: 10000, cgstPaise: 900, sgstPaise: 900, igstPaise: 0, totalPaise: 11800,
  });
});

test('exclusive 18%: 100 rupees + tax', () => {
  const r = calcLine({ qty: 1, pricePaise: 10000, gstRate: 18 }, { inclusive: false, applyTax: true });
  assert.deepEqual(r, { taxablePaise: 10000, cgstPaise: 900, sgstPaise: 900, igstPaise: 0, totalPaise: 11800 });
});

test('fractional qty (2.5 kg) inclusive 5%, cgst+sgst always equals tax', () => {
  const r = calcLine({ qty: 2.5, pricePaise: 4000, gstRate: 5 });
  assert.equal(r.totalPaise, 10000);
  assert.equal(r.taxablePaise + r.cgstPaise + r.sgstPaise, 10000);
});

test('composition shop: no tax', () => {
  const r = calcLine({ qty: 1, pricePaise: 11800, gstRate: 18 }, { inclusive: true, applyTax: false });
  assert.deepEqual(r, { taxablePaise: 11800, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, totalPaise: 11800 });
});

test('discount reduces taxable value', () => {
  const r = calcLine({ qty: 1, pricePaise: 11800, gstRate: 18, discountPaise: 1800 });
  assert.equal(r.totalPaise, 10000);
  assert.equal(r.taxablePaise, 8475);
});

test('bill round-off to nearest rupee', () => {
  const b = calcBill([{ qty: 1, pricePaise: 10050, gstRate: 0 }]);
  assert.equal(b.grandTotalPaise, 10100);
  assert.equal(b.roundOffPaise, 50);
});

test('interstate: whole tax in IGST, same total', () => {
  const r = calcLine({ qty: 1, pricePaise: 10000, gstRate: 18 }, { inclusive: false, applyTax: true, interstate: true });
  assert.deepEqual(r, { taxablePaise: 10000, cgstPaise: 0, sgstPaise: 0, igstPaise: 1800, totalPaise: 11800 });
});

test('isInterstate uses GSTIN state code; B2C is intra-state', () => {
  assert.equal(isInterstate('03ATDPS6433R1Z5', '07AAAAA0000A1Z5'), true);
  assert.equal(isInterstate('03ATDPS6433R1Z5', '03BWWPS7192E2ZV'), false);
  assert.equal(isInterstate('03ATDPS6433R1Z5', ''), false);
  assert.equal(isInterstate(null, '07AAAAA0000A1Z5'), false);
});

test('amount in words (Indian system)', () => {
  assert.equal(rupeesInWords(1474600), 'Rupees Fourteen Thousand Seven Hundred Forty Six Only');
  assert.equal(rupeesInWords(10000000), 'Rupees One Lakh Only');
  assert.equal(rupeesInWords(1234567800), 'Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight Only');
  assert.equal(rupeesInWords(10150), 'Rupees One Hundred One and Fifty Paise Only');
  assert.equal(rupeesInWords(0), 'Rupees Zero Only');
});

import { cleanAliases, expandWord, normalizeSearch, sameName, searchWords } from './search.ts';

test('search helpers: normalise, split, expand local words', () => {
  assert.equal(normalizeSearch('  3/4"  CPVC-Elbow '), '3/4 cpvc elbow');
  assert.deepEqual(searchWords('cpvc 3/4 cpvc'), ['cpvc', '3/4']);
  assert.ok(expandWord('kohni').includes('elbow'));
  assert.ok(expandWord('koh').includes('elbow')); // start of a local word is enough
  assert.ok(expandWord('elbow').includes('kohni'));
  assert.deepEqual(expandWord('ta'), ['ta']); // too short to expand
  assert.equal(cleanAliases(' Kohni, MOD ,kohni;; '), 'kohni, mod');
  assert.equal(cleanAliases('  '), null);
  assert.ok(sameName('CPVC Elbow 3/4"', 'cpvc  elbow 3/4'));
});

import { daysLeft, expiryState, isIsoDate, parseShopDate } from './expiry.ts';
test('expiry helpers: shop date formats, states', () => {
  assert.equal(parseShopDate('31/03/2027'), '2027-03-31');
  assert.equal(parseShopDate('5-1-27'), '2027-01-05');
  assert.equal(parseShopDate('03/2027'), '2027-03-31');
  assert.equal(parseShopDate('02/2028'), '2028-02-29');
  assert.equal(parseShopDate('31/02/2027'), null);
  assert.equal(parseShopDate('13/2027'), null);
  assert.equal(parseShopDate('soon'), null);
  assert.equal(isIsoDate('2027-02-30'), false);
  assert.equal(daysLeft('2027-01-01', '2026-12-31'), 1);
  assert.equal(expiryState('2026-12-30', '2026-12-31'), 'expired');
  assert.equal(expiryState('2027-01-30', '2026-12-31'), 'soon');
  assert.equal(expiryState('2027-03-01', '2026-12-31'), null);
  assert.equal(expiryState(null, '2026-12-31'), null);
});

test('GSTIN check digit catches typos', async () => {
  const { isValidGstin } = await import('./gst.ts');
  assert.equal(isValidGstin('27AAPFU0939F1ZV'), true);
  assert.equal(isValidGstin('03ATDPS6433R1Z5'), true);
  assert.equal(isValidGstin('03ATDPS6433R1Z6'), false); // last char wrong
  assert.equal(isValidGstin('03ATDPS6483R1Z5'), false); // one digit mistyped
  assert.equal(isValidGstin('03ATDPS6433R1Z'), false);
  assert.equal(isValidGstin(null), false);
});
