// Phase 8: backups
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { openDb } from './db/connection.ts';
import { MIGRATIONS } from './db/migrate.ts';
import { KEEP_DAILY, KEEP_OTHER, backupName, checkBackupFile, createBackupService, listBackups, replaceDatabase } from './services/backup.service.ts';
import { createProductService } from './services/product.service.ts';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'billsarthi-test-'));
const at = (iso: string) => new Date(`${iso}T18:30:00`);

function shop(dir: string) {
  const db = openDb(path.join(dir, 'billapp.db'));
  createProductService(db).create({ name: 'Tap', unit: 'pcs', salePricePaise: 100, purchasePricePaise: 50, minStockAlert: 0, gstRate: 18, openingStock: 1 });
  return { db, backup: createBackupService(db, dir) };
}

test('daily backup: one file per day, a real copy of the data, oldest beyond 30 days deleted', () => {
  const dir = tmp();
  const { backup } = shop(dir);
  for (let d = 0; d < 35; d++) backup.daily(new Date(2026, 9, 1 + d, 18, 30)); // 1 Oct .. 4 Nov
  backup.daily(at('2026-11-04')); // same day again: overwritten, not added
  const files = listBackups(backup.dir);
  assert.equal(files.length, KEEP_DAILY);
  assert.ok(files.every((f) => f.kind === 'daily'));
  assert.equal(files.filter((f) => f.date === '2026-11-04').length, 1);
  assert.ok(!files.some((f) => f.date === '2026-10-01'), 'oldest removed');
  const check = checkBackupFile(path.join(backup.dir, files[0].name));
  assert.ok(check.ok && check.products === 1);
});

test('manual / before-restore copies are kept separately (last 10)', () => {
  const { backup } = shop(tmp());
  for (let i = 0; i < 12; i++) backup.make('manual', new Date(2026, 11, 1, 9, i));
  backup.daily(at('2026-12-01'));
  const files = listBackups(backup.dir);
  assert.equal(files.filter((f) => f.kind === 'manual').length, KEEP_OTHER);
  assert.equal(files.filter((f) => f.kind === 'daily').length, 1);
  assert.match(backupName('manual', new Date(2026, 11, 1, 9, 5, 7)), /^billapp-2026-12-01_090507-manual\.db$/);
  // same second twice: second copy gets its own name instead of overwriting the first
  const t = new Date(2026, 11, 2, 10, 0, 0);
  const a = backup.make('before-restore', t);
  const b = backup.make('before-restore', t);
  assert.notEqual(a.name, b.name);
  assert.match(b.name, /_100000-2-before-restore\.db$/);
});

test('second copy folder: copied after each backup; a missing folder is reported, never breaks the backup', () => {
  const dir = tmp();
  const drive = tmp();
  const { backup } = shop(dir);
  backup.setFolder(drive);
  backup.daily();
  const out = path.join(drive, 'BillSarthi backups');
  assert.ok(listBackups(out).some((f) => f.kind === 'daily'));
  assert.equal(backup.status().lastCopyError, null);
  fs.rmSync(drive, { recursive: true }); // pendrive pulled out
  backup.daily();
  assert.match(backup.status().lastCopyError ?? '', /not found/);
  assert.ok(listBackups(backup.dir).length > 0);
  assert.throws(() => backup.setFolder(path.join(drive, 'nope')), /does not exist/);
});

test('restore check refuses damaged / foreign / newer files; replace swaps the data', () => {
  const dir = tmp();
  const { db, backup } = shop(dir);
  const good = backup.make('manual');
  const junk = path.join(dir, 'junk.db'); fs.writeFileSync(junk, 'not a database');
  assert.equal(checkBackupFile(junk).ok, false);
  const other = path.join(dir, 'other.db'); new Database(other).exec('CREATE TABLE x (a)'); // some other app's file
  assert.deepEqual(checkBackupFile(other), { ok: false, error: 'This is not a BillSarthi backup' });
  const newer = path.join(dir, 'newer.db'); fs.copyFileSync(backup.fileOf(good.name), newer);
  const n = new Database(newer); n.pragma(`user_version = ${MIGRATIONS.length + 1}`); n.close();
  assert.match((checkBackupFile(newer) as { error: string }).error, /newer version/);
  assert.throws(() => backup.fileOf('../billapp.db'), /Unknown backup/);

  // change the live data, then put the backup back
  createProductService(db).create({ name: 'Pipe', unit: 'pcs', salePricePaise: 100, purchasePricePaise: 50, minStockAlert: 0, gstRate: 18 });
  db.close();
  replaceDatabase(path.join(dir, 'billapp.db'), backup.fileOf(good.name));
  const again = openDb(path.join(dir, 'billapp.db'));
  assert.deepEqual(createProductService(again).list().rows.map((p) => p.name), ['Tap']);
  again.close();
});

test('an app update backs up the database before changing it', () => {
  const dir = tmp();
  const file = path.join(dir, 'billapp.db');
  openDb(file).close();
  const old = new Database(file); old.pragma(`user_version = ${MIGRATIONS.length - 1}`); old.close(); // pretend: one update pending
  // re-running the last migration on a db that already has it fails: the hook must still have run first
  let called = 0;
  try { openDb(file, () => { called++; }); } catch { /* expected here */ }
  assert.equal(called, 1);
  let fresh = 0;
  openDb(path.join(dir, 'new.db'), () => { fresh++; }).close(); // brand-new shop: nothing to back up
  assert.equal(fresh, 0);
});
