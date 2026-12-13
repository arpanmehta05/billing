import { app, ipcMain, net } from 'electron';
import { autoUpdater } from 'electron-updater';
import fs from 'node:fs';
import path from 'node:path';
import type { AppInfo } from '@bill/shared';

const EVERY = 4 * 60 * 60 * 1000;

/**
 * Updates: only when internet is there, downloaded quietly in the background, installed when the
 * shop closes the app (or at once with "Restart now"). Never interrupts billing.
 * Off in development and in builds made without an update address (no app-update.yml).
 */
export function startUpdater(): void {
  const info: AppInfo = { version: app.getVersion(), update: 'off' };
  ipcMain.handle('app:info', () => info);

  const feed = app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
  if (!feed) return;
  info.update = 'idle';

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // closing the app installs a downloaded update
  autoUpdater.logger = null;
  autoUpdater.on('checking-for-update', () => { if (info.update !== 'ready') info.update = 'checking'; });
  autoUpdater.on('update-not-available', () => { info.update = 'idle'; info.checkedAt = new Date().toISOString(); });
  autoUpdater.on('update-available', (u) => { info.update = 'downloading'; info.newVersion = u.version; info.percent = 0; });
  autoUpdater.on('download-progress', (p) => { info.percent = Math.round(p.percent); });
  autoUpdater.on('update-downloaded', (u) => { info.update = 'ready'; info.newVersion = u.version; info.checkedAt = new Date().toISOString(); });
  autoUpdater.on('error', (e) => { if (info.update !== 'ready') { info.update = 'error'; info.error = e.message.split('\n')[0]; } });

  const check = async () => {
    if (info.update === 'ready' || info.update === 'downloading') return;
    if (!net.isOnline()) { info.update = 'offline'; return; }
    try { await autoUpdater.checkForUpdates(); } catch { /* reported through 'error' */ }
  };
  ipcMain.handle('app:checkUpdate', async () => { await check(); return info; });
  // silent install, then open the new version
  ipcMain.handle('app:installUpdate', () => { if (info.update === 'ready') autoUpdater.quitAndInstall(true, true); });

  setTimeout(check, 20_000);          // let the shop start billing first
  setInterval(check, EVERY).unref();
}
