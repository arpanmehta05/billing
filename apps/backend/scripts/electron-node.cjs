// Run a script with Electron's own Node (better-sqlite3 is compiled for Electron, not for plain Node).
// Works the same in cmd, PowerShell and bash: no "VAR=1 command" syntax needed.
const { spawnSync } = require('node:child_process');
const electron = require('electron'); // path to electron.exe
const r = spawnSync(electron, process.argv.slice(2), { stdio: 'inherit', env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
process.exit(r.status ?? 1);
