import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { BackupCheck } from '@bill/shared';
import type { Db } from '../db/connection.ts';
import { checkBackupFile, replaceDatabase, type BackupService } from '../services/backup.service.ts';

const today = () => new Date().toLocaleDateString('sv-SE');

/**
 * Backup channels. Restore closes the database, puts the backup in its place and restarts the app.
 * BILLSARTHI_EXPORT_DIR / BILLSARTHI_RESTORE_FILE skip the file dialogs (used by the automated check).
 */
export function registerBackupIpc(db: Db, backup: BackupService, dbFile: string, onClosing: () => void): void {
  const win = (e: Electron.IpcMainInvokeEvent) => BrowserWindow.fromWebContents(e.sender)!;
  let picked: string | null = null; // file chosen in the open dialog: the screen never sends paths

  const inspect = (file: string, name: string): BackupCheck => {
    const r = checkBackupFile(file);
    if (!r.ok) throw new Error(r.error);
    return { name, bills: r.bills, products: r.products, lastBill: r.lastBill };
  };

  ipcMain.handle('backup:status', () => backup.status());
  ipcMain.handle('backup:now', () => { backup.make('manual'); return backup.status(); });
  ipcMain.handle('backup:openFolder', () => shell.openPath(backup.dir));

  ipcMain.handle('backup:export', async (e) => {
    const name = `BillSarthi-backup-${today()}.db`;
    const dir = process.env.BILLSARTHI_EXPORT_DIR;
    const dest = dir ? path.join(dir, name) : (await dialog.showSaveDialog(win(e), {
      title: 'Save a copy of all data', defaultPath: name, filters: [{ name: 'BillSarthi backup', extensions: ['db'] }],
    })).filePath;
    if (!dest) return null;
    backup.exportTo(dest);
    return { path: dest };
  });

  ipcMain.handle('backup:chooseFolder', async (e) => {
    const r = await dialog.showOpenDialog(win(e), { title: 'Folder for a second copy (Google Drive, OneDrive or pendrive)', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled || !r.filePaths[0] ? backup.status() : backup.setFolder(r.filePaths[0]);
  });
  ipcMain.handle('backup:clearFolder', () => backup.setFolder(null));

  /** our own backup by name, or a file from anywhere through the open dialog */
  ipcMain.handle('backup:check', (_e, name: string) => inspect(backup.fileOf(name), name));
  ipcMain.handle('backup:pickFile', async (e) => {
    const file = process.env.BILLSARTHI_RESTORE_FILE ?? (await dialog.showOpenDialog(win(e), {
      title: 'Choose a BillSarthi backup', properties: ['openFile'], filters: [{ name: 'BillSarthi backup', extensions: ['db'] }],
    })).filePaths[0];
    if (!file) return null;
    const info = inspect(file, path.basename(file));
    picked = file;
    return info;
  });

  ipcMain.handle('backup:restore', (_e, which: { name: string } | { picked: true }) => {
    const file = 'picked' in which ? picked : backup.fileOf(which.name);
    if (!file) throw new Error('Choose the backup file again');
    const r = checkBackupFile(file);
    if (!r.ok) throw new Error(r.error);
    // take the chosen backup aside first: nothing that happens next can touch it
    const chosen = `${dbFile}.chosen`;
    fs.copyFileSync(file, chosen);
    backup.make('before-restore'); // today's data is kept: restoring can be undone
    onClosing();
    db.close();
    replaceDatabase(dbFile, chosen);
    fs.rmSync(chosen, { force: true });
    // reply first, then restart: older backups are brought up to date by the migrations on start
    setTimeout(() => { app.relaunch(); app.exit(0); }, 300);
    return true;
  });
}
