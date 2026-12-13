// Single GST calculator used by frontend (cart preview) and backend (bill save).
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** the 15th character of a GSTIN is a check digit: catches almost every typo in the other 14 */
export function gstinCheckOk(g: string): boolean {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = GSTIN_CHARS.indexOf(g[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36] === g[14];
}
/** right shape and right check digit */
export const isValidGstin = (g: string | null | undefined): boolean => !!g && GSTIN_RE.test(g) && gstinCheckOk(g);

export interface LineInput {
  qty: number;
  pricePaise: number;
  gstRate: number;
  discountPaise?: number;
}
export interface LineTax {
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
}
export interface TaxOptions {
  /** price already includes GST (MRP style). */
  inclusive: boolean;
  /** false for composition / unregistered shops (Bill of Supply). */
  applyTax: boolean;
  /** buyer in another state: whole tax goes to IGST */
  interstate?: boolean;
}

/** State = first 2 digits of GSTIN. B2C (no customer GSTIN) is treated as intra-state. */
export function isInterstate(shopGstin?: string | null, customerGstin?: string | null): boolean {
  const a = shopGstin?.trim().slice(0, 2);
  const b = customerGstin?.trim().slice(0, 2);
  return !!a && !!b && a.length === 2 && b.length === 2 && a !== b;
}

export function calcLine(i: LineInput, o: TaxOptions = { inclusive: true, applyTax: true }): LineTax {
  const gross = Math.round(i.qty * i.pricePaise) - (i.discountPaise ?? 0);
  const rate = o.applyTax ? i.gstRate : 0;
  const taxable = o.inclusive ? Math.round((gross * 100) / (100 + rate)) : gross;
  const tax = o.inclusive ? gross - taxable : Math.round((gross * rate) / 100);
  if (o.interstate) return { taxablePaise: taxable, cgstPaise: 0, sgstPaise: 0, igstPaise: tax, totalPaise: taxable + tax };
  const cgst = Math.floor(tax / 2);
  return { taxablePaise: taxable, cgstPaise: cgst, sgstPaise: tax - cgst, igstPaise: 0, totalPaise: taxable + tax };
}

/** a discount % must be a number from 0 to 100 */
export const isPct = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;

/**
 * Rupee discount on one line: line % first, then the bill-wide % on what is left.
 * Applied before GST (it reduces the taxable value), so the bill discount is spread over every line
 * in proportion to its value and the GST on the invoice stays correct.
 */
export function lineDiscountPaise(qty: number, pricePaise: number, linePct = 0, billPct = 0): number {
  const gross = Math.round(qty * pricePaise);
  const afterLine = gross - Math.round((gross * linePct) / 100);
  const afterBill = afterLine - Math.round((afterLine * billPct) / 100);
  return gross - afterBill;
}

export interface BillTotals {
  lines: LineTax[];
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
}

export function calcBill(items: LineInput[], o?: TaxOptions): BillTotals {
  const lines = items.map((i) => calcLine(i, o));
  const sum = (k: keyof LineTax) => lines.reduce((s, l) => s + l[k], 0);
  const total = sum('totalPaise');
  const rounded = Math.round(total / 100) * 100;
  return {
    lines,
    taxablePaise: sum('taxablePaise'),
    cgstPaise: sum('cgstPaise'),
    sgstPaise: sum('sgstPaise'),
    igstPaise: sum('igstPaise'),
    roundOffPaise: rounded - total,
    grandTotalPaise: rounded,
  };
}
