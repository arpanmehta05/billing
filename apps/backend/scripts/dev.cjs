// Start the app against the Vite dev server (hot reload of the screens).
const { spawnSync } = require('node:child_process');
const electron = require('electron');
const r = spawnSync(electron, ['.'], { stdio: 'inherit', env: { ...process.env, VITE_DEV_URL: 'http://localhost:5173' } });
process.exit(r.status ?? 1);
