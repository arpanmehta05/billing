import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copyFileToClipboard, safeFileName, whatsappUrl, writePdf } from './share.ts';

test('whatsapp link: always +91 and ten digits; anything else only opens WhatsApp', () => {
  for (const p of ['9876543210', '+91 98765 43210', '09876543210', '919876543210'])
    assert.equal(whatsappUrl(p, true), 'whatsapp://send?phone=919876543210');
  assert.equal(whatsappUrl('98765-43210', false), 'https://web.whatsapp.com/send?phone=919876543210');
  for (const p of [null, '', '0161-2345678', '123&text=x']) assert.equal(whatsappUrl(p, true), 'whatsapp://');
  assert.equal(whatsappUrl(null, false), 'https://web.whatsapp.com/');
});

test('share pdf: file names Windows accepts, folder made when missing', () => {
  assert.equal(safeFileName('2026-27/0011'), '2026-27-0011');
  assert.equal(safeFileName('रामू "शर्मा" statement.'), 'रामू -शर्मा- statement');
  assert.equal(safeFileName(' .. '), 'bill');
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'share-')), 'BillSarthi bills');
  const f = writePdf(dir, 'A/1', Buffer.from('one'));
  assert.equal(path.basename(f), 'A-1.pdf');
  assert.equal(writePdf(dir, 'A/1', Buffer.from('two')), f);
  assert.equal(fs.readFileSync(f, 'utf8'), 'two');
});

test('share pdf: the file itself is on the clipboard', { skip: process.platform !== 'win32' && 'Windows only' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'share-'));
  const f = writePdf(dir, "रामू's $(calc) & [Sons] statement", Buffer.from('%PDF-1.4'));
  assert.equal(await copyFileToClipboard(f), true);
  assert.equal(await copyFileToClipboard(path.join(dir, 'missing.pdf')), false);
});
