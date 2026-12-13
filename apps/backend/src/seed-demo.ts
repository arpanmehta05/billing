// Fictional demo shop for screenshots / trying the app.  Usage:
//   npm -w @bill/backend run seed:demo -- /path/to/billapp.db     (refuses a DB that already has items)
import { openDb } from './db/connection.ts';
import { createBillingService } from './services/billing.service.ts';
import { createProductService } from './services/product.service.ts';
import { createPurchaseService } from './services/purchase.service.ts';
import { createSettingsService } from './services/settings.service.ts';
import { createStockService } from './services/stock.service.ts';

const file = process.argv[2];
if (!file) throw new Error('Usage: seed:demo -- <path to billapp.db>');
const db = openDb(file);
if ((db.prepare('SELECT COUNT(*) n FROM products').get() as { n: number }).n > 0) throw new Error('DB not empty, refusing to seed');

const settings = createSettingsService(db);
const products = createProductService(db);
const stock = createStockService(db);
const billing = createBillingService(db, settings, stock);
const purchases = createPurchaseService(db, settings, stock);

settings.update({
  shopName: 'Sarthi Traders', gstin: '03AABCS1234F1Z1', pan: 'AABCS1234F', phone: '98765-43210', email: 'sarthitraders@example.com',
  address: '12, Industrial Area Phase 2, Ludhiana, Punjab 141003', dealsIn: 'CCTV, DVR, NVR, Networking, Power Supplies',
  bankDetails: 'HDFC BANK A/C NO. 50200012345678 IFSC: HDFC0001234\nPNB BANK A/C NO. 0763002100012345 IFSC: PUNB0076300',
  terms: '1. Interest @24% p.a. will be charged if the bill is not paid within 30 days.\n2. Subject to LUDHIANA jurisdiction only.\n3. Goods once sold can not be taken back.\n4. Our responsibility ceases after the delivery of the goods.',
  printFormat: 'a4', scheme: 'regular', priceInclusive: false,
  upiId: 'sarthitraders@okhdfcbank', upiName: 'Sarthi Traders', paymentQr: null, showPaymentQr: true, customerMode: 'simple', requireName: false, requirePhone: false, gstFrom: null, billPrefix: null,
});

const rs = (r: number) => Math.round(r * 100);
// key, name, barcode, hsn, unit, sale, cost, opening stock, min alert, gst
const ITEMS: [string, string, string, string, 'pcs' | 'box', number, number, number, number, number][] = [
  ['dome', 'CP Plus 2MP Dome Camera', '8901001000011', '85258090', 'pcs', 1850, 1420, 30, 10, 18],
  ['bullet', 'CP Plus 2MP Bullet Camera', '8901001000012', '85258090', 'pcs', 1950, 1500, 28, 10, 18],
  ['dvr4', 'Hikvision 4CH DVR', '8901001000013', '85219090', 'pcs', 3650, 2900, 8, 5, 18],
  ['dvr8', 'Hikvision 8CH DVR', '8901001000014', '85219090', 'pcs', 5400, 4400, 6, 3, 18],
  ['poe', 'POE Switch 8 Port', '8901001000015', '85176290', 'pcs', 1050, 780, 10, 5, 18],
  ['cat6', 'CAT6 Cable 305m Box', '8901001000016', '85444999', 'box', 6800, 5600, 4, 3, 18],
  ['smps', 'SMPS Power Supply 12V 2A', '8901001000017', '85044090', 'pcs', 320, 230, 50, 15, 18],
  ['bnc', 'BNC Connector (Pack of 10)', '8901001000018', '85366990', 'pcs', 90, 55, 80, 20, 18],
  ['hdd', 'Seagate 1TB Surveillance HDD', '8901001000019', '84717020', 'pcs', 3800, 3300, 3, 5, 18],
  ['ties', 'Cable Ties 100 pcs', '8901001000020', '39269099', 'pcs', 60, 38, 90, 30, 5],
];
const id: Record<string, number> = {};
for (const [key, name, barcode, hsn, unit, sale, cost, open, min, gst] of ITEMS) {
  id[key] = products.create({
    name, barcode, hsn, unit, salePricePaise: rs(sale), purchasePricePaise: rs(cost), minStockAlert: min,
    gstRate: gst as 5 | 18, openingStock: open,
  }).id;
}
const pid = (k: string) => id[k];
const daysAgo = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString('sv-SE');

// purchases (stock in)
purchases.create({ supplierName: 'Ludhiana Electronics Wholesale', supplierGstin: '03AABCL2345M1ZN', invoiceNo: 'LEW/2291', invoiceDate: daysAgo(9),
  items: [{ productId: pid('dome'), qty: 20, costPaise: rs(1410) }, { productId: pid('smps'), qty: 40, costPaise: rs(225) }, { productId: pid('ties'), qty: 50, costPaise: rs(37) }] });
purchases.create({ supplierName: 'Delhi Security Systems', supplierGstin: '07AAACD5678K1ZA', invoiceNo: 'DSS-5517', invoiceDate: daysAgo(5),
  items: [{ productId: pid('dvr4'), qty: 6, costPaise: rs(2880) }, { productId: pid('poe'), qty: 8, costPaise: rs(770) }] });

// bills, oldest first so bill numbers follow dates
const sell = (items: [string, number][], pay: 'cash' | 'upi' | 'card' | 'credit', c: object = {}) =>
  billing.createBill({ items: items.map(([k, qty]) => ({ productId: pid(k), qty })), paymentMode: pay, ...c });
const b1 = sell([['dvr4', 2], ['dome', 8], ['smps', 8], ['bnc', 4]], 'credit',
  { customerName: 'Gurdev Security Solutions', customerPhone: '9815012345', customerAddress: 'Main Bazar, Khanna (Punjab)', customerGstin: '03AABCG4567H1ZR', customerState: 'Punjab' });
const b2 = sell([['dvr8', 2], ['poe', 2], ['cat6', 1]], 'upi',
  { customerName: 'Rajdhani Cam Traders', customerAddress: 'Karol Bagh, New Delhi', customerGstin: '07AAACR8901J1ZA', customerState: 'Delhi' });
const b3 = sell([['smps', 2], ['ties', 3]], 'cash');
const b4 = sell([['bullet', 6], ['dvr4', 1], ['hdd', 1], ['poe', 1]], 'credit',
  { customerName: 'Singh Telecom', customerPhone: '9876012345', customerAddress: 'Model Town, Ludhiana (Punjab)', customerGstin: '03AAFCS2345K1ZG', customerState: 'Punjab' });
const b5 = sell([['hdd', 2]], 'cash', { customerName: 'Walk-in test' });
billing.cancelBill(b5.id);
sell([['bnc', 2], ['ties', 2]], 'cash', { customerName: 'Harpreet Singh', customerPhone: '98140-11223' });

// spread bill dates (all were stamped "today")
for (const [b, d] of [[b1, 7], [b2, 4], [b3, 3], [b4, 1], [b5, 1]] as const)
  db.prepare("UPDATE bills SET bill_date = date('now','localtime', ?) WHERE id = ?").run(`-${d} day`, b.id);

const n = (t: string) => (db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n;
console.log(`seeded ${file}: ${n('products')} items, ${n('purchases')} purchases, ${n('bills')} bills`);
