import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type { BackupFile, BackupKind, BackupStatus } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import { MIGRATIONS } from '../db/migrate.ts';

/** daily copies kept: one month */
export const KEEP_DAILY = 30;
/** other kinds (before-update, manual, before-restore) kept */
export const KEEP_OTHER = 10;

// billapp-2026-12-13-daily.db, billapp-2026-12-13_173005-manual.db, billapp-2026-12-13_173005-2-manual.db
const NAME_RE = /^billapp-(\d{4}-\d{2}-\d{2})(?:_\d{4,6}(?:-\d+)?)?-(daily|before-update|manual|before-restore)\.db$/;
const pad = (n: number) => String(n).padStart(2, '0');
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** a consistent copy of the live database, even while the app is writing (VACUUM INTO also compacts it) */
export function snapshot(db: Db, dest: string): void {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  fs.rmSync(tmp, { force: true });
  db.prepare('VACUUM INTO ?').run(tmp);
  fs.renameSync(tmp, dest); // never leave a half-written backup under a real name
}

/**
 * One daily file per day (refreshed through the day). Every other copy gets its own name, and never
 * replaces an existing file: two restores in the same second must not overwrite each other's safety copy.
 */
export function backupName(kind: BackupKind, now = new Date(), dir?: string): string {
  if (kind === 'daily') return `billapp-${day(now)}-daily.db`;
  const stamp = `billapp-${day(now)}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  let name = `${stamp}-${kind}.db`;
  for (let i = 2; dir && fs.existsSync(path.join(dir, name)); i++) name = `${stamp}-${i}-${kind}.db`;
  return name;
}

export function listBackups(dir: string): BackupFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map((name) => ({ name, m: NAME_RE.exec(name) }))
    .filter((x): x is { name: string; m: RegExpExecArray } => !!x.m)
    .map(({ name, m }) => {
      const st = fs.statSync(path.join(dir, name));
      return { name, kind: m[2] as BackupKind, date: m[1], savedAt: st.mtime.toISOString(), bytes: st.size };
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt) || b.name.localeCompare(a.name));
}

/** delete the oldest copies beyond the limits; files that aren't ours are never touched */
export function prune(dir: string): void {
  const all = listBackups(dir);
  const old = [...all.filter((b) => b.kind === 'daily').slice(KEEP_DAILY), ...all.filter((b) => b.kind !== 'daily').slice(KEEP_OTHER)];
  for (const b of old) fs.rmSync(path.join(dir, b.name), { force: true });
}

/**
 * Is this file a BillSarthi database we can open? Checked before any restore:
 * readable SQLite, not damaged, has our tables, not made by a newer version of the app.
 */
export function checkBackupFile(file: string): { ok: true; bills: number; products: number; lastBill: string | null } | { ok: false; error: string } {
  let db: Database.Database | null = null;
  try {
    db = new Database(file, { readonly: true, fileMustExist: true });
    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') return { ok: false, error: 'This backup file is damaged' };
    const tables = new Set((db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]).map((r) => r.name));
    if (!['shop_settings', 'products', 'bills'].every((t) => tables.has(t))) return { ok: false, error: 'This is not a BillSarthi backup' };
    const version = db.pragma('user_version', { simple: true }) as number;
    if (version > MIGRATIONS.length) return { ok: false, error: 'This backup was made by a newer version of BillSarthi. Update the app first' };
    const n = (sql: string) => (db!.prepare(sql).get() as { n: number }).n;
    const lastBill = (db.prepare('SELECT MAX(bill_date) AS d FROM bills').get() as { d: string | null }).d;
    return { ok: true, bills: n('SELECT COUNT(*) AS n FROM bills'), products: n('SELECT COUNT(*) AS n FROM products'), lastBill };
  } catch {
    return { ok: false, error: 'This is not a BillSarthi backup' };
  } finally {
    db?.close();
  }
}

interface Config { folder: string | null; lastAt: string | null; lastCopyError: string | null }

/**
 * Backups live in <data>/backups. Settings for them sit in <data>/backup.json, outside the database,
 * so restoring an old backup never forgets where the second copy goes.
 */
export function createBackupService(db: Db, dataDir: string) {
  const dir = path.join(dataDir, 'backups');
  const cfgFile = path.join(dataDir, 'backup.json');
  const readCfg = (): Config => {
    try { return { folder: null, lastAt: null, lastCopyError: null, ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')) }; } catch { return { folder: null, lastAt: null, lastCopyError: null }; }
  };
  const writeCfg = (c: Config) => fs.writeFileSync(cfgFile, JSON.stringify(c, null, 2));

  /** second copy: Google Drive / OneDrive folder or a pendrive. A missing folder must never stop the shop */
  const copyOut = (file: string, cfg: Config): Config => {
    if (!cfg.folder) return { ...cfg, lastCopyError: null };
    try {
      if (!fs.existsSync(cfg.folder)) throw new Error(`Folder not found: ${cfg.folder} (pendrive removed?)`);
      const out = path.join(cfg.folder, 'BillSarthi backups');
      fs.mkdirSync(out, { recursive: true });
      fs.copyFileSync(file, path.join(out, path.basename(file)));
      prune(out);
      return { ...cfg, lastCopyError: null };
    } catch (e) {
      return { ...cfg, lastCopyError: (e as Error).message };
    }
  };

  const make = (kind: BackupKind, now = new Date()): BackupFile => {
    const file = path.join(dir, backupName(kind, now, dir));
    snapshot(db, file);
    prune(dir);
    writeCfg({ ...copyOut(file, readCfg()), lastAt: now.toISOString() });
    return listBackups(dir).find((b) => b.name === path.basename(file))!;
  };

  const status = (): BackupStatus => {
    const cfg = readCfg();
    return { dir, folder: cfg.folder, lastAt: cfg.lastAt, lastCopyError: cfg.lastCopyError, files: listBackups(dir) };
  };

  return {
    dir,
    make,
    status,
    /** startup / every hour / on close: refresh today's daily copy */
    daily(now = new Date()): BackupFile { return make('daily', now); },
    setFolder(folder: string | null): BackupStatus {
      const f = folder?.trim() || null;
      if (f && !fs.existsSync(f)) throw new Error('That folder does not exist');
      writeCfg({ ...readCfg(), folder: f, lastCopyError: null });
      if (f) make('manual'); // first copy right away, so the shop sees it working
      return status();
    },
    /** copy to any place the user picks (pendrive, another PC) */
    exportTo(dest: string): void { snapshot(db, dest); },
    /** a file from our own backups folder (names only: never a path from the screen) */
    fileOf(name: string): string {
      if (!NAME_RE.test(name)) throw new Error('Unknown backup');
      const f = path.join(dir, name);
      if (!fs.existsSync(f)) throw new Error('Backup not found');
      return f;
    },
  };
}
export type BackupService = ReturnType<typeof createBackupService>;

/** Copy the chosen backup over the live database file. The caller closes the database first and restarts the app after. */
export function replaceDatabase(dbFile: string, backupFile: string): void {
  const tmp = `${dbFile}.restore`;
  fs.copyFileSync(backupFile, tmp);
  for (const ext of ['-wal', '-shm']) fs.rmSync(dbFile + ext, { force: true }); // old journal would be replayed onto the restored file
  fs.renameSync(tmp, dbFile);
}
