// Builds release/BillSarthi-Setup-<version>.exe  (npm run dist  /  npm run release)
//
// Where the installed app looks for updates is decided when the installer is built:
//   default                                  GitHub Releases of arpanmehta05/billing (public repo)
//   BILLSARTHI_GITHUB=owner/repo             another GitHub repo
//   BILLSARTHI_UPDATE_URL=https://.../       any web folder (S3, own site…) instead of GitHub
//   BILLSARTHI_UPDATES=off                   no automatic updates (new Setup.exe by hand)
// Publishing (npm run release) needs GH_TOKEN; building (npm run dist) does not.
const url = process.env.BILLSARTHI_UPDATE_URL;
const [owner, repo] = (process.env.BILLSARTHI_GITHUB || 'arpanmehta05/billing').split('/');
const updates = process.env.BILLSARTHI_UPDATES !== 'off';

module.exports = {
  appId: 'in.billsarthi.app',
  productName: 'BillSarthi',
  // install folder (%LOCALAPPDATA%\Programs\billsarthi) and update cache are named from this, not from "@bill/backend"
  extraMetadata: { name: 'billsarthi' },
  executableName: 'BillSarthi',
  directories: { output: '../../release', buildResources: 'assets' },
  // main.js / preload.js are bundles (esbuild): only better-sqlite3 is needed beside them
  files: ['dist/main.js', 'dist/preload.js', 'assets/**', 'package.json', { from: '../frontend/dist', to: 'renderer' }],
  asar: true,
  asarUnpack: ['**/*.node'],
  // use the Electron already in node_modules (no extra download); better-sqlite3 there is already built for it (npm run rebuild)
  electronDist: '../../node_modules/electron/dist',
  electronVersion: require('electron/package.json').version, // exact version of the Electron in node_modules
  npmRebuild: false,
  // the Electron copied from node_modules carries its demo app: not needed in the shop's install
  afterPack: async (ctx) => {
    require('node:fs').rmSync(require('node:path').join(ctx.appOutDir, 'resources', 'default_app.asar'), { force: true });
  },
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: 'assets/icon.png' },
  nsis: {
    // one click, no admin rights, installs for this Windows user; updates install the same way, silently
    oneClick: true,
    perMachine: false,
    createDesktopShortcut: 'always',
    createStartMenuShortcut: true,
    shortcutName: 'BillSarthi',
    // the shop's data in %APPDATA%\BillSarthi is never removed, not even by uninstall
    deleteAppDataOnUninstall: false,
    artifactName: 'BillSarthi-Setup-${version}.${ext}',
  },
  publish: !updates ? null : url ? [{ provider: 'generic', url }] : [{ provider: 'github', owner, repo, releaseType: 'draft' }],
};
