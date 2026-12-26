# Releasing BillSarthi

## Build the installer

```
npm run dist
```

Output: `release/BillSarthi-Setup-<version>.exe` (about 100 MB). The version comes from `apps/backend/package.json` (`"version"`): raise it for every release (1.0.0 → 1.0.1 → 1.1.0).

After any `npm install`, run `npm run rebuild` once, so better-sqlite3 is compiled for Electron (the installer uses that copy as it is).

## First install on the shop laptop

1. Copy `BillSarthi-Setup-x.y.z.exe` to the laptop (pendrive / WhatsApp / Drive) and double-click it.
2. Windows may show "Windows protected your PC" (the installer is not code-signed): **More info → Run anyway**.
3. It installs in a few seconds, no admin password needed, and puts **BillSarthi** on the desktop and in the Start menu.

The shop's data lives in `%APPDATA%\BillSarthi` (database, backups). Installing, updating and even uninstalling never delete it.

## Updates

### By hand (always works, no internet needed)
Build the new version, send the new `Setup.exe`, double-click it on the shop laptop. It replaces the app and keeps all data. Before the new version changes the database it saves a "Before update" backup by itself.

### Automatic (when the laptop has internet)
The app checks every few hours, downloads quietly, and installs when the shop closes the app (or at once with **Restart now** in the top bar). Billing is never interrupted.

The update address is **built into the installer**. By default it is this project's GitHub Releases: **github.com/arpanmehta05/billing** (public repo; only the installer is published there, never the shop's data).

**Publish a new version with one button (works from a phone)**
1. Raise `"version"` in `apps/backend/package.json` and, if you like, write what is new in `docs/release-notes/<version>.md`. Get both into `main`.
2. github.com/arpanmehta05/billing → **Actions** → **Publish release** → **Run workflow** (branch `main`).

GitHub builds the installer, runs the tests, installs and opens the app on Windows, and only then publishes. Every shop laptop updates itself after that.

**Publish by hand from a Windows PC**
1. Raise `"version"` in `apps/backend/package.json` (e.g. 1.0.0 → 1.0.1).
2. Make a GitHub token: github.com → Settings → Developer settings → Fine-grained tokens → only this repo, permission *Contents: Read and write*.
3. In PowerShell:
   ```
   $env:GH_TOKEN = "<token>"
   npm run release
   ```
   This builds and uploads `BillSarthi-Setup-x.y.z.exe`, its `.blockmap` and `latest.yml` to a **draft** release `v x.y.z`.
4. On github.com/arpanmehta05/billing/releases, open the draft and click **Publish release**. Shop laptops pick it up the next time they are online.

Other places, if ever needed:

**A. Any web folder** (S3 bucket, own website, Netlify, …)
```
set BILLSARTHI_UPDATE_URL=https://your-site.example/billsarthi/
npm run dist
```
Upload these three files from `release/` to that folder, every release:
`latest.yml`, `BillSarthi-Setup-x.y.z.exe`, `BillSarthi-Setup-x.y.z.exe.blockmap`.
The app reads `latest.yml` to learn the newest version.

**B. Another GitHub repo:** `set BILLSARTHI_GITHUB=owner/repo` before `npm run release` (it must be public: the shop laptop has no token).

**No automatic updates:** `set BILLSARTHI_UPDATES=off` before `npm run dist`; Settings → App version then says updates come as a Setup file.

## Optional: code signing
A code-signing certificate (from a certificate authority, yearly fee) removes the "Windows protected your PC" warning. Set `CSC_LINK` / `CSC_KEY_PASSWORD` before `npm run dist`; nothing else changes.
