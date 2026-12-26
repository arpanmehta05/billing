import type {
  Bill, BillItem, CreateBillResult, Customer, CustomerLedger, Dashboard, GstSummary, OrderList, Product, StockValuation, Supplier, SupplierLedger,
} from '@bill/shared';
import { effectiveScheme, todayIso } from '@bill/shared';
import type { ShopSettings } from '@bill/shared';

/**
 * A made-up shop for the guided tour: every screen has something to point at, even on the first day,
 * and the real khata is never shown or touched. The api client answers from here while the tour runs.
 */
const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return d.toLocaleDateString('sv-SE'); };

const product = (id: number, name: string, sale: number, cost: number, stock: number, min = 5): Product => ({
  id, name, size: null, category: null, expiryDate: null, barcode: null, hsn: null, unit: 'pcs', salePricePaise: sale * 100,
  purchasePricePaise: cost * 100, currentStock: stock, minStockAlert: min, gstRate: 0, aliases: null, soldCount: 10 - id,
});
const PRODUCTS = [product(1, 'Kohni 3/4', 25, 18, 40), product(2, 'Nal (Bib Cock)', 180, 140, 2), product(3, 'PVC Pipe 1"', 220, 170, 30), product(4, 'Tape', 20, 12, 1)];

const item = (p: Product, qty: number): BillItem => ({
  productId: p.id, name: p.name, hsn: null, unit: p.unit, qty, pricePaise: p.salePricePaise, discountPaise: 0, gstRate: 0,
  taxablePaise: qty * p.salePricePaise, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, totalPaise: qty * p.salePricePaise,
});

function shopData(shop: ShopSettings) {
  const scheme = effectiveScheme(shop, todayIso()) === 'composition' ? 'composition' : 'unregistered';
  const bill = (id: number, back: number, items: BillItem[], credit: boolean): Bill => {
    const total = items.reduce((s, i) => s + i.totalPaise, 0);
    return {
      id, billNo: `SAMPLE/000${id}`, billDate: day(back), status: 'active', customerName: 'Ramesh Kumar', customerPhone: '9876543210', customerAddress: null,
      customerGstin: null, customerState: null, customerId: 1, taxablePaise: total, cgstPaise: 0, sgstPaise: 0, igstPaise: 0, interstate: false, roundOffPaise: 0,
      totalPaise: total, paymentMode: credit ? 'credit' : 'cash', billDiscountPct: 0, discountPaise: 0, items, scheme, shopGstin: null,
    };
  };
  const b1 = bill(1, 12, [item(PRODUCTS[0], 10), item(PRODUCTS[2], 5)], true); // 1350
  const b2 = bill(2, 0, [item(PRODUCTS[1], 2), item(PRODUCTS[3], 1)], false); // 380
  const bills = [b2, b1];

  const customer = (id: number, name: string, balance: number, back: number): Customer => ({
    id, name, phone: `987654321${id - 1}`, address: null, gstin: null, state: null, openingBalancePaise: 0, notes: null,
    balancePaise: balance * 100, oldestDue: day(back), lastPaymentOn: day(3), lastBillOn: day(back),
  });
  const customers = [customer(1, 'Ramesh Kumar', 850, 12), customer(2, 'Suresh Plumber', 400, 5)];
  const ledger: CustomerLedger = {
    customer: customers[0],
    entries: [
      { kind: 'bill', id: 1, date: b1.billDate, ref: b1.billNo, debitPaise: b1.totalPaise, creditPaise: 0, balancePaise: b1.totalPaise, cancelled: false,
        bill: { items: b1.items.map((i) => ({ name: i.name, qty: i.qty, unit: i.unit, pricePaise: i.pricePaise, amountPaise: i.totalPaise })), discountPaise: 0, taxPaise: 0, roundOffPaise: 0 } },
      { kind: 'payment', id: 1, date: day(3), ref: 'cash', debitPaise: 0, creditPaise: 50000, balancePaise: 85000, cancelled: false },
    ],
  };

  const supplier: Supplier = {
    id: 1, name: 'Sharma Pipes', phone: '9812345678', address: null, gstin: null, openingBalancePaise: 500000, notes: null,
    balancePaise: 400000, lastPaymentOn: day(2), lastPurchaseOn: day(6),
  };
  const supplierLedger: SupplierLedger = {
    supplier,
    entries: [
      { kind: 'opening', id: 0, date: '', ref: '', debitPaise: 500000, creditPaise: 0, balancePaise: 500000, cancelled: false },
      { kind: 'goods', id: 1, date: day(6), ref: '', debitPaise: 200000, creditPaise: 0, balancePaise: 700000, cancelled: false },
      { kind: 'payment', id: 1, date: day(2), ref: 'cash', debitPaise: 0, creditPaise: 300000, balancePaise: 400000, cancelled: false },
    ],
  };

  const split = (cash: number, upi: number) => ({ cash: cash * 100, upi: upi * 100, card: 0, bank: 0, cheque: 0, credit: 0 });
  const sales = [900, 1400, 700, 2100, 1200, 1650, 1830];
  const dashboard = {
    today: { bills: 6, salesPaise: 183000, byMode: split(1330, 500), receivedPaise: 50000, receivedByMode: split(500, 0), paidOutPaise: 0, cashInHandPaise: 183000 },
    month: { bills: 48, salesPaise: 978000, byMode: split(6000, 3780) },
    last7: sales.map((s, i) => ({ date: day(6 - i), salesPaise: s * 100, bills: 4 })),
    udhaar: { totalDuePaise: 125000, dueCount: 2, top: customers },
    payable: { totalDuePaise: supplier.balancePaise, dueCount: 1 },
    lowStock: { count: 2, rows: [PRODUCTS[3], PRODUCTS[1]] },
    expiringCount: 0, stockValuePaise: 611200, recentBills: bills,
  } satisfies Dashboard;

  const orders: OrderList = {
    items: [
      { id: 1, productId: 2, name: 'Nal (Bib Cock)', unit: 'pcs', qty: 10, currentStock: 2 },
      { id: 2, productId: null, name: 'Safed cement', unit: '', qty: null, currentStock: null },
    ],
    low: [{ productId: 4, name: 'Tape', unit: 'pcs', currentStock: 1, qty: 9 }],
  };

  const none = { taxablePaise: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };
  const gst = { month: todayIso().slice(0, 7), sales: { docCount: 0, rows: [], totals: none }, purchases: { docCount: 0, rows: [], totals: none },
    net: { cgstPaise: 0, sgstPaise: 0, igstPaise: 0, totalPaise: 0 } } satisfies GstSummary;
  const stockRows = PRODUCTS.map((p) => ({ id: p.id, name: p.name, unit: p.unit, stock: p.currentStock, costPaise: p.purchasePricePaise, valuePaise: p.currentStock * p.purchasePricePaise,
    salePricePaise: p.salePricePaise, saleValuePaise: p.currentStock * p.salePricePaise }));
  const sum = (k: 'valuePaise' | 'saleValuePaise') => stockRows.reduce((s, r) => s + r[k], 0);
  const stock = { rows: stockRows, totalCostValuePaise: sum('valuePaise'), totalSaleValuePaise: sum('saleValuePaise') } satisfies StockValuation;

  return { b1, bills, customers, ledger, supplier, supplierLedger, dashboard, orders, gst, stock };
}

/** one everyday bill, to show how a printed one looks */
export const sampleBill = (shop: ShopSettings): Bill => shopData(shop).bills[0];

/** reads that show the real thing in the tour too: the shop's own settings, the backup list, the app version */
const REAL = new Set(['settings:get', 'backup:status', 'app:info']);

/** answers one api call from the sample shop. undefined = ask the real app. Everything that would save is refused. */
export function demoApi(shop: ShopSettings) {
  const d = shopData(shop);
  return (channel: string, payload?: unknown): unknown => {
    switch (channel) {
      case 'product:list': {
        const q = String((payload as { search?: string } | undefined)?.search ?? '').trim().toLowerCase();
        const rows = q ? PRODUCTS.filter((p) => p.name.toLowerCase().includes(q)) : PRODUCTS;
        return { rows, total: rows.length };
      }
      case 'product:byBarcode': return null;
      case 'product:taxCheck': return { noHsn: 0, zeroGst: 0, total: 0 };
      case 'customer:list': return { rows: d.customers, totalDuePaise: 125000, dueCount: 2 };
      case 'customer:ledger': return d.ledger;
      case 'supplier:list': return { rows: [d.supplier], totalDuePaise: d.supplier.balancePaise, dueCount: 1 };
      case 'supplier:ledger': return d.supplierLedger;
      case 'bill:list': return { rows: d.bills, total: d.bills.length };
      case 'bill:get': return d.b1;
      case 'bill:create': return { ...d.bills[0], negativeStock: [] } satisfies CreateBillResult; // nothing is saved
      case 'stock:orders': return d.orders;
      case 'report:dashboard': return d.dashboard;
      case 'report:gstSummary': return d.gst;
      case 'report:stockValuation': return d.stock;
      default:
        if (REAL.has(channel)) return undefined;
        throw new Error('Tour');
    }
  };
}
