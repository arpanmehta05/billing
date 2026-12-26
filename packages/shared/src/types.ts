// 12 and 28 kept for old stock/bills; 3 and 40 added after the 2025 slab change
export const GST_RATES = [0, 3, 5, 12, 18, 28, 40] as const;
export type GstRate = (typeof GST_RATES)[number];

// mtr/ft for pipe and wire, bag for cement, can for paint, roll/coil for tape and pipe, set/pair for fittings
export const UNITS = ['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'dozen', 'mtr', 'ft', 'bag', 'can', 'roll', 'coil', 'set', 'pair'] as const;
export type Unit = (typeof UNITS)[number];

export const CATEGORIES = ['pipes', 'fittings', 'taps', 'sanitary', 'cement', 'putty', 'paint', 'tools', 'misc'] as const;
export type Category = (typeof CATEGORIES)[number];

/**
 * Suggested HSN and GST when a category is picked on a new item (GST rates after the Sept 2025 change).
 * Only a starting point: the owner's CA should confirm them; every item can still be changed.
 */
export const CATEGORY_DEFAULTS: Record<Category, { hsn: string | null; gst: GstRate | null }> = {
  pipes: { hsn: '3917', gst: 18 },
  fittings: { hsn: '3917', gst: 18 },
  taps: { hsn: '8481', gst: 18 },
  sanitary: { hsn: '6910', gst: 18 },
  cement: { hsn: '2523', gst: 18 },
  putty: { hsn: '3214', gst: 18 },
  paint: { hsn: '3209', gst: 18 },
  tools: { hsn: '8205', gst: 18 },
  misc: { hsn: null, gst: null },
};

/** name as printed on bills and lists: 'CPVC Elbow' + '3/4"' */
export const itemLabel = (p: { name: string; size?: string | null }) => (p.size ? `${p.name} ${p.size}` : p.name);

export interface Product {
  id: number;
  name: string;
  /** size / variant: 1/2", 3/4", 4L, 20 kg */
  size: string | null;
  category: Category | null;
  /** YYYY-MM-DD: earliest expiry of the stock in hand; null = doesn't expire (pipes, taps) */
  expiryDate: string | null;
  barcode: string | null;
  hsn: string | null;
  unit: Unit;
  salePricePaise: number;
  purchasePricePaise: number;
  currentStock: number;
  minStockAlert: number;
  gstRate: GstRate;
  /** other names the shop uses: 'kohni, mod' */
  aliases: string | null;
  /** how many active bill lines sold this item (used to rank search results) */
  soldCount: number;
}

/** openingStock is for create and import, countedStock for update. Every stock change goes through stock_logs. */
export interface ProductInput {
  name: string;
  barcode?: string | null;
  hsn?: string | null;
  unit: Unit;
  salePricePaise: number;
  purchasePricePaise: number;
  minStockAlert: number;
  gstRate: GstRate;
  openingStock?: number;
  /** edit form: what is really in the shop now; left out = stock not touched */
  countedStock?: number;
  aliases?: string | null;
  size?: string | null;
  category?: Category | null;
  expiryDate?: string | null;
}

/** CSV import result: rows are numbered as in the file (header = row 1) */
export interface ProductImportResult {
  added: number;
  /** already in Items: their stock was set to the number in the file */
  updated: number;
  skipped: { row: number; name: string; reason: string }[];
}

export interface ProductListQuery {
  search?: string;
  lowStock?: boolean;
  /** with no search text: 'popular' = best sellers first (billing), default A-Z */
  sort?: 'name' | 'popular';
  /** leave this product out (item form duplicate check while editing) */
  excludeId?: number;
  /** one category, or 'none' for items without a category */
  category?: Category | 'none';
  /** only items expired or expiring within EXPIRY_SOON_DAYS, soonest first */
  expiring?: boolean;
  /** only items with no HSN code or 0% GST (GST readiness check) */
  missingTax?: boolean;
  page?: number;
  limit?: number;
}

export interface ProductListResult {
  rows: Product[];
  total: number;
}

// ---- settings ----
export const SCHEMES = ['regular', 'composition', 'unregistered'] as const;
export type Scheme = (typeof SCHEMES)[number];

export const PRINT_FORMATS = ['a4', 'thermal'] as const;
export type PrintFormat = (typeof PRINT_FORMATS)[number];

export interface ShopSettings {
  shopName: string;
  gstin: string | null;
  pan: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  /** 'Deals in: ...' line under the shop name */
  dealsIn: string | null;
  bankDetails: string | null;
  terms: string | null;
  printFormat: PrintFormat;
  scheme: Scheme;
  /** sale prices already include GST (MRP style) */
  priceInclusive: boolean;
  /** UPI VPA, e.g. shopname@okhdfcbank. When set, each bill gets a QR with its amount pre-filled. */
  upiId: string | null;
  /** payee name shown in the customer's UPI app */
  upiName: string | null;
  /** owner's own QR image as a data: URL, used when no UPI ID is set */
  paymentQr: string | null;
  /** print the payment QR on bills */
  showPaymentQr: boolean;
  /** YYYY-MM-DD the GST registration is valid from: until then bills stay Bill of Supply, no GST. null = from now */
  gstFrom: string | null;
  /** optional bill-number prefix, max 3 letters/digits (e.g. GST -> GST/2026-27/0001); null = 2026-27/0001 */
  billPrefix: string | null;
  /** billing screen: 'simple' = name + mobile only, 'full' = also address / GSTIN / state (B2B) */
  customerMode: CustomerMode;
  /** refuse to save a bill without a customer name */
  requireName: boolean;
  /** refuse to save a bill without a mobile number */
  requirePhone: boolean;
}

export const CUSTOMER_MODES = ['simple', 'full'] as const;
export type CustomerMode = (typeof CUSTOMER_MODES)[number];

/**
 * Indian mobile number as typed at the counter: spaces, dashes, +91 / 91 / 0 in front are fine.
 * Returns the plain 10 digits (starting 6-9), or null if it isn't a mobile number.
 */
export function normalizeMobile(raw: string | null | undefined): string | null {
  let d = String(raw ?? '').replace(/[\s\-().]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** name@bank style UPI ID */
export const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

/** UPI deep link; amount in paise is pre-filled so the customer only confirms */
export function upiLink(upiId: string, payee: string | null, amountPaise: number, note?: string): string {
  // pa is kept raw (validated by UPI_RE): several UPI apps reject an encoded '@'
  const parts = [`pa=${upiId.trim()}`];
  if (payee) parts.push(`pn=${encodeURIComponent(payee)}`);
  if (amountPaise > 0) parts.push(`am=${(amountPaise / 100).toFixed(2)}`);
  parts.push('cu=INR');
  if (note) parts.push(`tn=${encodeURIComponent(note)}`);
  return `upi://pay?${parts.join('&')}`;
}

// ---- billing ----
// 'card' stays only so old bills still display; 'credit' is shown as Udhaar everywhere
export const PAYMENT_MODES = ['cash', 'upi', 'card', 'credit'] as const;
/** what the billing screen offers for a new bill */
export const BILL_PAYMENT_MODES = ['cash', 'upi', 'credit'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export interface BillItemInput {
  productId: number;
  qty: number;
  /** override sale price (bargaining); defaults to product price */
  pricePaise?: number;
  /** line discount, 0-100 %. The server turns it into discount_paise. */
  discountPct?: number;
}

export interface BillInput {
  items: BillItemInput[];
  customerName?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  customerGstin?: string | null;
  customerState?: string | null;
  /** customer picked from the suggestions; otherwise found by mobile number, or created when name + mobile are given */
  customerId?: number | null;
  paymentMode: PaymentMode;
  /** discount % on the whole bill, applied after line discounts */
  billDiscountPct?: number;
}

export interface BillItem {
  productId: number;
  name: string;
  hsn: string | null;
  unit: Unit;
  qty: number;
  pricePaise: number;
  discountPaise: number;
  gstRate: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}

export interface BillSummary {
  id: number;
  billNo: string;
  billDate: string;
  status: 'active' | 'cancelled';
  customerName: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  customerGstin: string | null;
  customerState: string | null;
  customerId: number | null;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  /** buyer in another state: tax shown as IGST */
  interstate: boolean;
  roundOffPaise: number;
  totalPaise: number;
  paymentMode: PaymentMode;
  /** % typed for the whole bill (0 = none) */
  billDiscountPct: number;
  /** total rupees given off, line + bill discounts */
  discountPaise: number;
}

export interface Bill extends BillSummary {
  items: BillItem[];
  /** the shop's GST scheme when this bill was made: old bills print the way they were made */
  scheme: Scheme;
  /** the shop's GSTIN printed on this bill (null when not registered then) */
  shopGstin: string | null;
}

/** scheme for a bill made on `today`: before the "GST from" date the shop is not registered yet */
export function effectiveScheme(shop: Pick<ShopSettings, 'scheme' | 'gstFrom'>, today: string): Scheme {
  return shop.gstFrom && today < shop.gstFrom ? 'unregistered' : shop.scheme;
}
export const BILL_PREFIX_RE = /^[A-Z0-9]{1,3}$/;

/** items to fix before the first GST bill */
export interface TaxCheck { noHsn: number; zeroGst: number; total: number }

/** negativeStock = names of products whose stock went below zero (bill still saved). */
export interface CreateBillResult extends Bill {
  negativeStock: string[];
}

export interface BillListQuery {
  /** e.g. 'credit' = udhaar bills only */
  paymentMode?: PaymentMode;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface BillListResult {
  rows: BillSummary[];
  total: number;
}

// ---- purchases ----
export interface PurchaseItemInput {
  productId: number;
  qty: number;
  /** cost per unit, excluding GST (all-in cost for non-regular shops) */
  costPaise: number;
  /** YYYY-MM-DD printed on this lot, if it expires */
  expiryDate?: string | null;
}

export interface PurchaseInput {
  supplierName: string;
  supplierGstin?: string | null;
  invoiceNo?: string | null;
  /** YYYY-MM-DD, defaults to today */
  invoiceDate?: string | null;
  notes?: string | null;
  items: PurchaseItemInput[];
  /** supplier picked from the suggestions; otherwise found by name, or added */
  supplierId?: number | null;
  /** paid with this purchase; the rest goes to the supplier's khata. Leave out = paid in full */
  paidPaise?: number;
  /** how the paid part was paid (default cash) */
  payMode?: ReceiptMode;
}

export interface PurchaseItem {
  productId: number;
  name: string;
  unit: Unit;
  qty: number;
  costPaise: number;
  gstRate: number;
  expiryDate: string | null;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}

export interface PurchaseSummary {
  id: number;
  supplierName: string;
  supplierGstin: string | null;
  invoiceNo: string | null;
  invoiceDate: string;
  notes: string | null;
  interstate: boolean;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  supplierId: number | null;
  /** counts in the supplier khata (purchases entered before the khata existed don't) */
  onKhata: boolean;
  /** paid along with the purchase (active payments only) */
  paidNowPaise: number;
}

export interface Purchase extends PurchaseSummary {
  items: PurchaseItem[];
}

export interface PurchaseListQuery {
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface PurchaseListResult {
  rows: PurchaseSummary[];
  total: number;
}

// ---- order list ----
export interface OrderItem {
  id: number;
  /** null: typed by hand, not in Items */
  productId: number | null;
  name: string;
  unit: string;
  /** null: how much is not decided */
  qty: number | null;
  currentStock: number | null;
}

export interface OrderList {
  items: OrderItem[];
  /** running low and not on the list yet; qty = suggested amount */
  low: { productId: number; name: string; unit: string; currentStock: number; qty: number }[];
}

// ---- reports ----
export interface GstRow {
  gstRate: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

export interface GstSection {
  rows: GstRow[];
  totals: Omit<GstRow, 'gstRate'>;
  /** number of bills / purchase invoices in the month */
  docCount: number;
}

export interface GstSummary {
  month: string;
  /** output tax: active bills only */
  sales: GstSection;
  /** input tax credit: purchase invoices */
  purchases: GstSection;
  /** output minus input; negative = credit carried forward */
  net: { cgstPaise: number; sgstPaise: number; igstPaise: number; totalPaise: number };
}

export interface StockValuationRow {
  id: number;
  name: string;
  unit: Unit;
  stock: number;
  costPaise: number;
  /** max(stock,0) * cost */
  valuePaise: number;
  salePricePaise: number;
  saleValuePaise: number;
}

export interface StockValuation {
  rows: StockValuationRow[];
  totalCostValuePaise: number;
  totalSaleValuePaise: number;
}

export interface DateRange {
  dateFrom?: string;
  dateTo?: string;
}

// ---- customers & udhaar ----
export const RECEIPT_MODES = ['cash', 'upi', 'bank', 'cheque'] as const;
export type ReceiptMode = (typeof RECEIPT_MODES)[number];

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  gstin: string | null;
  state: string | null;
  openingBalancePaise: number;
  notes: string | null;
  /** udhaar still to come: opening + udhaar bills - payments (negative = advance paid) */
  balancePaise: number;
  /** date of the oldest udhaar bill not yet covered by payments (first-in, first-out), null if nothing due */
  oldestDue: string | null;
  lastPaymentOn: string | null;
  lastBillOn: string | null;
}

export interface CustomerInput {
  name: string;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  state?: string | null;
  openingBalancePaise?: number;
  notes?: string | null;
}

export interface CustomerListQuery {
  search?: string;
  /** only customers with udhaar to collect */
  dueOnly?: boolean;
  sort?: 'balance' | 'oldest' | 'name';
  limit?: number;
}

export interface CustomerListResult {
  rows: Customer[];
  /** total udhaar to collect across all customers (positive balances only) */
  totalDuePaise: number;
  dueCount: number;
}

export interface PaymentInput {
  customerId: number;
  amountPaise: number;
  mode: ReceiptMode;
  /** YYYY-MM-DD, defaults to today */
  paidOn?: string | null;
  note?: string | null;
}

/** one line of a customer's khata, oldest first */
export interface LedgerEntry {
  /** 'goods': taken from a supplier on credit, amount only */
  kind: 'opening' | 'bill' | 'payment' | 'purchase' | 'goods';
  /** bill id or payment id (0 for opening) */
  id: number;
  date: string;
  /** bill number, or payment mode / note */
  ref: string;
  /** udhaar added (bills, opening) */
  debitPaise: number;
  /** money received */
  creditPaise: number;
  /** balance after this line; cancelled lines don't change it */
  balancePaise: number;
  cancelled: boolean;
  /** customer khata, bill lines only: what was in the bill */
  bill?: MiniBill;
}

/** A bill in short. Item amounts - discount + tax + round off = the bill total. */
export interface MiniBill {
  items: { name: string; qty: number; unit: string; pricePaise: number; amountPaise: number }[];
  discountPaise: number;
  /** GST added on top; 0 when prices already include it */
  taxPaise: number;
  roundOffPaise: number;
}

// ---- suppliers (what the shop owes) ----
export interface Supplier {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  gstin: string | null;
  openingBalancePaise: number;
  notes: string | null;
  /** still to pay: opening + khata purchases - payments (negative = advance given) */
  balancePaise: number;
  lastPaymentOn: string | null;
  lastPurchaseOn: string | null;
}

export interface SupplierInput {
  name: string;
  phone?: string | null;
  address?: string | null;
  gstin?: string | null;
  openingBalancePaise?: number;
  notes?: string | null;
}

export interface SupplierListQuery {
  search?: string;
  /** only suppliers the shop still has to pay */
  dueOnly?: boolean;
  sort?: 'balance' | 'name';
  limit?: number;
}

export interface SupplierListResult {
  rows: Supplier[];
  /** total the shop has to pay (positive balances only) */
  totalDuePaise: number;
  dueCount: number;
}

export interface SupplierPaymentInput {
  supplierId: number;
  amountPaise: number;
  mode: ReceiptMode;
  /** YYYY-MM-DD, defaults to today */
  paidOn?: string | null;
  note?: string | null;
}

export interface SupplierGoodsInput {
  supplierId: number;
  amountPaise: number;
  /** YYYY-MM-DD, defaults to today */
  takenOn?: string | null;
  note?: string | null;
}

export interface SupplierLedger {
  supplier: Supplier;
  /** kind 'purchase' adds (debit = owed more), 'payment' reduces */
  entries: LedgerEntry[];
}

export interface CustomerLedger {
  customer: Customer;
  entries: LedgerEntry[];
}

// ---- dashboard ----
/** money by payment mode (bills use cash / upi / credit / card; udhaar payments use cash / upi / bank / cheque) */
export interface ModeSplit { cash: number; upi: number; credit: number; card: number; bank: number; cheque: number }

export interface SalesTotals {
  bills: number;
  salesPaise: number;
  byMode: ModeSplit;
}

export interface Dashboard {
  today: SalesTotals & {
    /** udhaar paid back today */
    receivedPaise: number;
    receivedByMode: ModeSplit;
    /** paid to suppliers today */
    paidOutPaise: number;
    /** cash sales + udhaar paid back in cash - suppliers paid in cash */
    cashInHandPaise: number;
  };
  month: SalesTotals;
  /** oldest first, today last; days without sales are 0 */
  last7: { date: string; salesPaise: number; bills: number }[];
  udhaar: { totalDuePaise: number; dueCount: number; top: Customer[] };
  /** what the shop owes its suppliers */
  payable: { totalDuePaise: number; dueCount: number };
  lowStock: { count: number; rows: Product[] };
  expiringCount: number;
  /** stock at purchase cost */
  stockValuePaise: number;
  recentBills: BillSummary[];
}

// ---- backups ----
export type BackupKind = 'daily' | 'before-update' | 'manual' | 'before-restore';
export interface BackupFile {
  name: string;
  kind: BackupKind;
  /** YYYY-MM-DD from the file name */
  date: string;
  /** ISO time the file was last written */
  savedAt: string;
  bytes: number;
}
export interface BackupStatus {
  /** where the app keeps its own copies */
  dir: string;
  /** second copy: Google Drive / OneDrive folder or pendrive; null = none */
  folder: string | null;
  lastAt: string | null;
  /** last copy to the second folder failed (pendrive removed, …) */
  lastCopyError: string | null;
  /** newest first */
  files: BackupFile[];
}
/** what is inside a backup, shown before restoring it */
export interface BackupCheck { name: string; bills: number; products: number; lastBill: string | null }

// ---- app version / updates ----
export interface AppInfo {
  version: string;
  /** off = no update address in this build (or running from source) */
  update: 'off' | 'idle' | 'offline' | 'checking' | 'downloading' | 'ready' | 'error';
  newVersion?: string;
  percent?: number;
  error?: string;
  checkedAt?: string;
}
