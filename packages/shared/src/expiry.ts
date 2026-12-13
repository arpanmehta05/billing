/** Expiry dates are plain local dates 'YYYY-MM-DD' (no time zone), so string order = date order. */

export const EXPIRY_SOON_DAYS = 30;

/** true for a real calendar date in YYYY-MM-DD */
export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** today as YYYY-MM-DD in the shop's local time */
export const todayIso = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** whole days from today to the expiry date (negative = already expired) */
export function daysLeft(expiry: string, today = todayIso()): number {
  return Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export type ExpiryState = 'expired' | 'soon' | null;
export function expiryState(expiry: string | null | undefined, today = todayIso()): ExpiryState {
  if (!expiry) return null;
  const d = daysLeft(expiry, today);
  return d < 0 ? 'expired' : d <= EXPIRY_SOON_DAYS ? 'soon' : null;
}

/**
 * Dates as shops write them: 2027-03-31, 31/03/2027, 31-03-27, or just 03/2027 (packs often print only
 * month and year: taken as the last day of that month). Returns YYYY-MM-DD or null if not a date.
 */
export function parseShopDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (isIsoDate(s)) return s;
  const year = (y: string) => (y.length === 2 ? `20${y}` : y);
  const pad = (n: string | number) => String(n).padStart(2, '0');
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (m) {
    const iso = `${year(m[3])}-${pad(m[2])}-${pad(m[1])}`;
    return isIsoDate(iso) ? iso : null;
  }
  m = /^(\d{1,2})[/.-](\d{4}|\d{2})$/.exec(s);
  if (m) {
    const y = Number(year(m[2])), mo = Number(m[1]);
    if (mo < 1 || mo > 12) return null;
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return `${y}-${pad(mo)}-${pad(last)}`;
  }
  return null;
}

/** 2027-03-31 -> 31 Mar 2027 */
export function formatShopDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1];
  return `${Number(d)} ${mon} ${y}`;
}
