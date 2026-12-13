# BillSarthi: plan for a sanitary / hardware store

The app was first built for a shop that scans barcodes (its demo data is CCTV cameras), so it leans on barcodes and exact product names. This plan adapts it to a sanitary / hardware / paint shop with no barcodes, walk-in customers and plumbers / contractors on udhaar.

Rules for every phase:
- Improve the existing app. No rewrite, no change of database (SQLite) or framework (Electron + React) without asking first.
- Database changes are small additive migrations (`apps/backend/src/db/migrations/NNN_*.sql`): no existing data is lost.
- Each phase ends with typecheck + tests, a check in an isolated test copy, and a note of what changed and how to test it.

Status: `[x]` done, `[~]` in progress, `[ ]` not started.

---

## Already done

- [x] Dark "Forge" theme (graphite + copper), Inter font, bold weights, compact icon sidebar, Lucide icons instead of text symbols
- [x] Copper app icon; File / Edit / View / Window / Help menu bar removed
- [x] Window no longer scrolls on its own; billing fits a 1366×768 laptop screen
- [x] Payment QR in Settings (UPI ID → QR with the bill amount, or an uploaded QR image), printed on every bill
- [x] Print fixes: long bills continue on page 2, A4 / 80mm page size from Settings, no dark margins on paper
- [x] Ctrl+Enter can no longer save the same bill twice
- [x] Discount: per-line Disc % and Bill discount %, applied before GST, shown on A4 invoice and thermal receipt
- [x] Customer GST details (address, GSTIN, state) folded behind a link on the billing screen

---

## Phase 1: Item search and suggestions while typing  `[x]`

**Problem now.** Search is a single `name LIKE '%text%'` (`product.service.ts`). "cpvc 3/4" only matches if those exact words appear in that order; "3/4 cpvc", "kohni" or "tonti" find nothing. Results are A–Z, not by what sells most. In billing the dropdown can't be moved with arrow keys; Enter always adds the first result. The add-item form gives no suggestions, so the same item can be created twice.

**Done** (migration `007_item_search.sql`, tests in `apps/backend/src/product.test.ts`):
- [x] Search word by word, in any order, across name + aliases (+ barcode / HSN)
- [x] Built-in Hindi / local words: kohni = elbow, tonti = tap, simit = cement, putti = putty, nali = hose / pipe, regmal = sandpaper, rang = paint, and more
- [x] Per-item **Aliases** field (e.g. "kohni, mod") on the item form
- [x] Rank results: names starting with the typed text first, then by how often the item sells
- [x] Billing and purchase: Arrow keys to pick, Enter to add, cursor jumps to that line's Qty box, Enter in Qty returns to search, Esc closes the list
- [x] Empty search box shows the top-selling items
- [x] Add-item form: show existing similar items while typing the name; block an exact duplicate name

Notes: a synonym must match a whole word ("tonti" finds Tap, not Tape); what you type may be the start of a word ("koh", "elb"). More local words can be added to `SYNONYM_GROUPS` in `packages/shared/src/search.ts`, or per item in the Aliases field.

## Phase 2: Item details for this trade  `[x]`

**Done** (migration `008_item_details.sql`, tests in `apps/backend/src/product.test.ts`):
- [x] Separate **Size / variant** field (1/2", 3/4", 1", 4L, 20 kg …). Bills, search, lists and reports show name + size ("CPVC Elbow 3/4"")
- [x] **Category** (Pipes, Fittings, Taps & Valves, Sanitaryware, Cement, Putty & Primer, Paint, Hardware & Tools, Misc) with a filter in Items
- [x] New units: mtr, ft, bag, can, roll, coil, set, pair (decimals already work, so 2.5 mtr is fine)
- [x] "Save + next size": keeps name, category, unit, GST, HSN, other names; clears size, rates, stock; cursor goes to Size
- [x] Duplicate check on name + size together ("CPVC Elbow" + 3/4" and an old "CPVC Elbow 3/4" count as the same item)
- [x] Suggested HSN and GST when a category is picked (Pipes/Fittings 3917, Taps 8481, Sanitaryware 6910, Cement 2523, Putty 3214, Paint 3209, Tools 8205; all 18%). **Confirm with the owner's CA**; change them in `CATEGORY_DEFAULTS` (`packages/shared/src/types.ts`)
- [x] Item import from CSV (Items > Import CSV): preview with errors per row, bad / duplicate rows skipped with their row number, sample file to download

Notes: Excel files are not read directly; in Excel use File > Save As > CSV UTF-8 (reading .xlsx would need an extra library; ask if wanted). Old items keep working with no size or category; they can be edited any time.

## Phase 3: Expiry dates  `[x]`

Solvent cement, adhesives, paint, primer, wall putty, white cement and sealants have shelf lives; pipes, taps and fittings don't.

**Done** (migration `009_expiry.sql`, tests in `purchase.test.ts` and `gst.test.ts`):
- [x] Optional expiry date on the item (item form) and on each purchase line (blank for pipes and taps)
- [x] The item's date follows its **oldest** stock: a new lot replaces the date only once the old stock has run out; otherwise the earlier of the two dates stays, so fresh stock never hides an old lot's alert
- [x] "Expiring in 30 days" filter in Items (expired items first), with "Expired 8 Dec 2026" / "Expires in 12 days" tags in Items, search results and the bill
- [x] Warning (not a block) in billing when an expired item is in the bill
- [x] CSV import reads an Expiry column (31/03/2027, 31-03-27, or just 03/2027 = end of that month)

Notes: this is the simple version (one date per item, not stock per batch). If the shop sells off an old lot early, edit the item and set the newer date. Full batch-wise stock is much heavier; only if really needed.

## Phase 4: Billing screen for walk-in customers  `[x]`

**Done** (migration `010_customer_fields.sql`, tests in `billing.test.ts`):
- [x] Settings → **Billing screen**: "Name + mobile only" (default; address / GSTIN stay behind a link for the odd GST bill) or "Full (B2B)" (address, GSTIN, state always shown)
- [x] Toggles "Customer name required" and "Mobile number required" (both off by default); the bill can't be saved until they're filled, checked on screen and on the server
- [x] 10-digit mobile check: +91, 0, spaces and dashes are accepted and stored as the plain 10 digits; numbers not starting 6-9 are refused
- [x] Editable **rate** on each bill line (special rates for plumbers / contractors), with the normal rate shown underneath; the item's own price doesn't change
- [x] Empty "Consignee" box removed from the A4 invoice for walk-in bills (B2B bills with a GSTIN show "Same as receiver")
- [x] Barcode wording removed from billing; Barcode is the last, optional field on the item form

## Phase 5: Udhaar (credit) and customers  `[x]`

A person building a house buys again and again over weeks, then clears everything at once. The app must remember them and their running balance.

**Done** (migration `011_customers_udhaar.sql`, tests in `apps/backend/src/customer.test.ts`):

**Payment modes**
- [x] Payment options are **Cash / UPI / Udhaar**. Card is gone from the billing screen (old card bills still show "Card"). Credit is shown as **Udhaar** everywhere (bill, invoice, lists); the stored value stays `credit`, so old bills are untouched
- [x] Udhaar only with a customer name + 10-digit mobile (checked on screen and on the server)

**Customers**
- [x] Customers are saved automatically from any bill with name + mobile; the mobile number identifies them (one customer per number)
- [x] Billing: typing a name or mobile **suggests saved customers** (with their udhaar); Up/Down + Enter or click fills name, mobile, address, GSTIN; shows "Previous udhaar ₹X since <date>"
- [x] Add / edit a customer from the Udhaar tab, with an **opening balance** for udhaar from the old diary
- [x] Old udhaar bills that already had a name + 10-digit mobile were linked to customers by the migration

**Udhaar tab (new sidebar item)**
- [x] Customers with udhaar, total udhaar at the top; sort by highest / oldest pending / A–Z; search name or mobile
- [x] "Pending since" = oldest udhaar bill not yet covered by payments (payments clear the oldest first); red after 60 days
- [x] Khata per customer: udhaar bills, payments, running balance; open / reprint any bill from it
- [x] **"Payment mila"**: cash / UPI / bank / cheque, "Full" button for the whole balance, part payments, date and note; more than due = advance
- [x] Wrong payment entry: **Undo** strikes it out (kept in the khata, not counted)
- [x] Printable / PDF **account statement** for the customer (WhatsApp friendly)
- [x] Udhaar bills marked in the Bills list, with an "Udhaar only" filter; cancelling an udhaar bill removes it from the balance (balance is always worked out live, never stored)

Not done yet (small follow-ups if wanted): "previous balance / total due" printed on the udhaar bill itself; WhatsApp share button (today: Save PDF, then send).

## Phase 6: Dashboard (Home)  `[x]`

New **Home** item at the top of the sidebar; the app now opens on it ("New bill" button top right). Numbers refresh whenever the window comes back into focus.
- [x] Today: sales total and bill count, this month's total
- [x] **Cash in drawer** = cash sales + udhaar paid back in cash today (what should be in the galla); UPI = UPI sales + udhaar paid by UPI
- [x] Udhaar given today, udhaar paid back today, total udhaar outstanding with the top 5 customers
- [x] Last 7 days bar chart (hover a bar for the amount and bill count)
- [x] Low-stock list; **"Make purchase entry for these"** opens a purchase pre-filled with every low item (qty = enough to reach twice the alert level, editable)
- [x] Stock value at purchase price; warning when items are expired / expiring in 30 days
- [x] Recent 8 bills: click to view / reprint; cancelled bills struck through
- Tests: `apps/backend/src/dashboard.test.ts`

## Phase 7: GST registration (the owner is applying for a GSTIN)  `[x]`

Migration `012_gst_registration.sql`, tests in `apps/backend/src/gst-registration.test.ts`.
- [x] Settings → **GST registration**: "Not registered yet" / "Registered: Regular" / "Registered: Composition". GSTIN optional while not registered (can be typed in early)
- [x] Not registered: **Bill of Supply**, no GST added, no GSTIN printed; item HSN codes and GST rates are kept for later
- [x] Regular or Composition **needs a GSTIN**, checked for shape *and* its check digit (catches a mistyped character); state shown from the first 2 digits. Customer GSTINs get the same check
- [x] Every bill saves the scheme and GSTIN it was made under: **old bills never change** when GST is switched on, reprints look exactly like the original
- [x] "GST from" date: before it, new bills stay without GST (enter the GSTIN as soon as it arrives, set the date on the certificate)
- [x] Optional **bill-number prefix** (up to 3 letters, e.g. `GST/2026-27/0001`), its own gap-free series; keeps invoice numbers within GST's 16-character limit
- [x] **GST readiness** in Settings: how many items have no HSN code / 0% GST, "Show these items" opens Items with that filter
- [x] Composition bills print "Composition taxable person, not eligible to collect tax on supplies" and the GSTIN
- [x] GST summary report (GSTR-1 / 3B) counts only bills made under Regular GST, so sales from before registration stay out
- Existing shops on "Regular" with no GSTIN were moved to "Not registered yet" by the migration (that is what they really were)

Later, if the CA asks: GSTR-1 JSON / Excel export in the government format; HSN-wise summary table.

## Phase 8: Safety: backups  `[x]`

Code: `apps/backend/src/services/backup.service.ts`, `apps/backend/src/ipc/backup.ts`, Settings → Backups (`BackupSection.tsx`). Tests: `apps/backend/src/backup.test.ts`.
- [x] **Automatic backup** to `%APPDATA%\BillSarthi\backups`: when the app opens, every hour while open, and when it closes. One file per day, **last 30 days kept**
- [x] **Before every app update**: if a new version is about to change the database, a "Before update" copy is made first
- [x] Copies are made with SQLite `VACUUM INTO`: a clean, consistent copy even while bills are being saved
- [x] **Second copy folder** (Settings): pick the Google Drive / OneDrive folder or a pendrive; every backup is copied there too (Drive uploads it when internet is on). A missing folder / pulled-out pendrive is shown in red, never stops billing
- [x] **Back up now** and **Save a copy to…** (any place, e.g. pendrive to carry to another PC)
- [x] **Restore** from the list or from a file: shows what is inside (bills, items, last bill date) and asks first; refuses damaged files, other apps' files and backups from a newer app version; saves a "Before restore" copy first so a restore can be undone; restarts the app. Older backups are brought up to date automatically
- Direct Google Drive upload (sign-in inside the app) was not built: the Drive/OneDrive desktop folder does the same job with no passwords in the app

## Phase 9: Installer and updates  `[x]`

How to build, install and publish updates: **[docs/RELEASE.md](docs/RELEASE.md)**.
- [x] `npm run dist` → `release/BillSarthi-Setup-1.0.0.exe` (electron-builder, NSIS): one-click install, no admin, desktop + Start menu shortcut
- [x] Data stays in `%APPDATA%\BillSarthi`: install, update and uninstall never touch it (tested: uninstall kept the database)
- [x] **Auto-update** (electron-updater): checks only when online (20 s after start, then every 4 h), downloads quietly, installs when the app is closed or with **Restart now** in the top bar; Settings → App version shows the state + "Check for update". A "Before update" backup is made automatically before a new version changes the database
- [x] Update address is set when building: any web folder (`BILLSARTHI_UPDATE_URL`) or GitHub Releases (`BILLSARTHI_GITHUB`); without it, updates come as a new Setup.exe (data kept)
- [x] Tested end to end on this PC: installed 1.0.0, it found 1.0.1 on a test server, downloaded it, installed silently and reopened as 1.0.1
- [x] App version shown in Settings → App version (not in the sidebar)
- [x] `npm run typecheck` / `npm test` / `npm run dev` fixed for npm 12 / Node 24 on Windows
- [ ] **To decide:** where updates are hosted (GitHub Releases or a web folder), then build the shop's installer with that address
- [ ] Optional: code-signing certificate (removes the "Windows protected your PC" warning on first install)

---

## What already works (keep it)

- GST maths and round-off; CGST + SGST, IGST for other states
- Bill numbers never skip, even when a bill is cancelled
- Stock goes negative with a warning instead of blocking the sale
- Cancelled bills return their stock
- All money stored as whole paise, so no rounding errors

---

## Phase 10: Suppliers khata (what the shop has to pay)  `[x]`

The opposite of Udhaar: there the shop *collects* money, here it *gives* money.
- [x] **Suppliers** tab in the sidebar: every supplier, how much is still to pay, last purchase, last payment; total to pay at the top
- [x] Purchase entry asks **Paid in full / Pay later (udhaar) / Part paid** (+ cash, UPI, bank, cheque). Whatever is not paid goes to that supplier's khata
- [x] Supplier name suggests as you type (with what you already owe them); a new name is saved as a supplier by itself
- [x] Supplier khata: purchases (+) and payments (−) by date with the running "to pay"; **Payment diya** for full or part payment; a wrong payment can be undone (kept, struck out)
- [x] **Print statement** for a supplier (A4 / PDF): purchases, payments and the balance to pay, to check against the supplier's own account
- [x] Opening balance for what was owed before the app (old diary)
- [x] Home: "To pay suppliers" under Udhaar outstanding; **cash paid to a supplier today comes out of "Cash in drawer"**
- [x] Purchases list marks purchases still on udhaar
- [x] Old purchases (before this phase) become suppliers for suggestions but owe nothing (they were settled outside the app)
- [x] English + Hindi; tests: `supplier.test.ts` (6)
