const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const tail = r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? ' ' + ONES[r % 10] : ''}`;
  return [h ? `${ONES[h]} Hundred` : '', tail].filter(Boolean).join(' ');
}

function words(n: number): string {
  const units: [number, string][] = [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']];
  const out: string[] = [];
  for (const [size, name] of units) {
    const q = Math.floor(n / size);
    if (q) out.push(`${below1000(q)} ${name}`);
    n %= size;
  }
  if (n) out.push(below1000(n));
  return out.join(' ');
}

/** 1474600 paise -> 'Rupees Fourteen Thousand Seven Hundred Forty Six Only' (Indian lakh/crore system) */
export function rupeesInWords(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  const base = `Rupees ${words(rupees) || 'Zero'}`;
  return `${base}${p ? ` and ${words(p)} Paise` : ''} Only`;
}
