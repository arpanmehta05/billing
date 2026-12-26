import { app, BrowserWindow, Menu } from 'electron';
import path from 'node:path';
import { openDb } from './db/connection.ts';
import { registerIpc } from './ipc/index.ts';
import { registerBackupIpc } from './ipc/backup.ts';
import { startUpdater } from './updater.ts';
import { backupName, createBackupService, prune, snapshot } from './services/backup.service.ts';

// before any app.getPath(): data folder becomes .../BillSarthi
app.setName('BillSarthi');

const ICON = path.join(__dirname, '../assets/icon.png');

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: 'BillSarthi',
    backgroundColor: '#f7f4ec', // same as the screens' background: no flash on start
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const dev = process.env.VITE_DEV_URL;
  if (dev) win.loadURL(dev);
  // installed app: screens are packed next to main.js (renderer/); from source: the Vite build folder
  else win.loadFile(app.isPackaged ? path.join(__dirname, '../renderer/index.html') : path.join(__dirname, '../../frontend/dist/index.html'));
}

app.whenReady().then(() => {
  app.dock?.setIcon(ICON);
  // No File/Edit/View/Window/Help bar on Windows/Linux. Copy/paste/undo in inputs still work without it.
  // macOS keeps the default menu: there Cmd+C/V only work through the Edit menu.
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  const dataDir = app.getPath('userData');
  const dbFile = path.join(dataDir, 'billapp.db');
  const backupsDir = path.join(dataDir, 'backups');
  // an app update is about to change the database: keep a copy of it as it was
  const db = openDb(dbFile, (raw) => { snapshot(raw, path.join(backupsDir, backupName('before-update', new Date(), backupsDir))); prune(backupsDir); });
  const backup = createBackupService(db, dataDir);
  let closing = false;
  const daily = () => { if (closing) return; try { backup.daily(); } catch (e) { console.error('backup failed', e); } };
  daily();                                  // on start
  setInterval(daily, 60 * 60 * 1000).unref(); // every hour, if the app stays open all day
  app.on('before-quit', daily);               // and on close, so today's last bills are in it
  registerIpc(db);
  registerBackupIpc(db, backup, dbFile, () => { closing = true; });
  startUpdater();
  createWindow();
});

app.on('window-all-closed', () => app.quit());
