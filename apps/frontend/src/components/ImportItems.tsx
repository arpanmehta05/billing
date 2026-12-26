import { useState, type ChangeEvent } from 'react';
import { CATEGORIES, CATEGORY_DEFAULTS, GST_RATES, UNITS, itemLabel, parseShopDate, toPaise } from '@bill/shared';
import type { Category, GstRate, ProductImportResult, ProductInput, Unit } from '@bill/shared';
import { FileUp, Download, CheckCircle2, TriangleAlert } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import en from '../i18n/en.json';
import hi from '../i18n/hi.json';

interface Props {
  onClose: () => void;
  onDone: () => void;
}

const SAMPLE = [
  'Name,Size,Category,Unit,Sale price,Purchase price,GST %,HSN,Opening stock,Low stock alert,Other names,Expiry',
  'CPVC Elbow,1/2",Fittings,pcs,18,12,18,3917,100,20,"kohni, mod"',
  'CPVC Elbow,3/4",Fittings,pcs,28,19,18,3917,80,20,"kohni, mod"',
  'Ultratech Cement,50 kg,Cement,bag,420,385,18,2523,40,10,simit',
  'Asian Wall Putty,40 kg,Putty,bag,950,820,,,10,3,putti,09/2027',
  'PVC Pipe,1",Pipes,mtr,45,32,18,3917,300,50,',
];

/** header words people actually use in their Excel sheets -> our field */
const HEADERS: Record<string, string[]> = {
  name: ['name', 'item', 'item name', 'product', 'product name', 'naam', 'saman'],
  size: ['size', 'variant', 'saiz'],
  category: ['category', 'group', 'type'],
  unit: ['unit', 'uom'],
  sale: ['sale price', 'sale', 'rate', 'price', 'selling price', 'mrp', 'sale rate'],
  purchase: ['purchase price', 'purchase', 'cost', 'cost price', 'buy price', 'purchase rate'],
  gst: ['gst %', 'gst', 'gst rate', 'tax', 'tax %'],
  hsn: ['hsn', 'hsn code', 'hsn/sac'],
  stock: ['opening stock', 'stock', 'qty', 'quantity', 'current stock'],
  min: ['low stock alert', 'min stock', 'minimum stock', 'reorder level', 'min'],
  aliases: ['other names', 'aliases', 'alias', 'local name'],
  itemNo: ['item no'],
  expiry: ['expiry', 'expiry date', 'exp', 'exp date', 'expires', 'best before'],
};

const UNIT_WORDS: Record<string, Unit> = {
  nos: 'pcs', no: 'pcs', pc: 'pcs', piece: 'pcs', pieces: 'pcs', pcs: 'pcs',
  m: 'mtr', meter: 'mtr', metre: 'mtr', meters: 'mtr', mtrs: 'mtr',
  feet: 'ft', foot: 'ft', l: 'ltr', litre: 'ltr', liter: 'ltr', kgs: 'kg',
  bags: 'bag', cans: 'can', rolls: 'roll', coils: 'coil', sets: 'set', pairs: 'pair', doz: 'dozen', boxes: 'box',
};

/** RFC 4180-ish CSV: quotes, "" inside quotes, newlines inside quotes; comma, semicolon or tab separated */
function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = [',', ';', '\t'].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const num = (s: string) => {
  const v = s.replace(/[₹,\s%]/g, '');
  return v === '' ? null : Number(v);
};

interface Row {
  rowNo: number;
  itemNo?: number;
  input?: ProductInput;
  error?: string;
  note?: string;
}

function toRows(cells: string[][], catName: (c: Category) => string[]): { rows: Row[]; missing: string[] } {
  const head = (cells[0] ?? []).map((h) => h.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\(.*\)/, '').trim());
  const col: Record<string, number> = {};
  for (const [field, words] of Object.entries(HEADERS)) {
    const i = head.findIndex((h) => words.includes(h));
    if (i >= 0) col[field] = i;
  }
  const missing = ['name', 'sale'].filter((f) => col[f] === undefined);
  if (missing.length) return { rows: [], missing };

  const rows = cells.slice(1).map((r, i): Row => {
    const rowNo = i + 2;
    const get = (f: string) => (col[f] === undefined ? '' : (r[col[f]] ?? '').trim());
    const notes: string[] = [];
    const name = get('name');
    if (!name) return { rowNo, error: 'Name is empty' };

    let category: Category | null = null;
    const catText = get('category').toLowerCase();
    if (catText) {
      category = CATEGORIES.find((c) => c === catText || catName(c).some((n) => n.toLowerCase() === catText)) ?? null;
      if (!category) notes.push(`category "${get('category')}" not known, left blank`);
    }
    const unitText = get('unit').toLowerCase().replace(/\.$/, '');
    const unit = (unitText ? (UNITS as readonly string[]).includes(unitText) ? unitText : UNIT_WORDS[unitText] : 'pcs') as Unit | undefined;
    if (!unit) return { rowNo, error: `Unit "${get('unit')}" not known (use ${UNITS.join(', ')})` };

    const sale = num(get('sale'));
    if (sale === null || !Number.isFinite(sale) || sale < 0) return { rowNo, error: 'Sale price missing or not a number' };
    const purchase = num(get('purchase')) ?? 0;
    if (!Number.isFinite(purchase) || purchase < 0) return { rowNo, error: 'Purchase price is not a number' };

    const def = category ? CATEGORY_DEFAULTS[category] : null;
    let gst = num(get('gst'));
    if (gst === null) {
      gst = def?.gst ?? 0;
      notes.push(def?.gst != null ? `GST ${gst}% from category` : 'GST empty, set to 0%');
    }
    if (!(GST_RATES as readonly number[]).includes(gst)) return { rowNo, error: `GST ${get('gst')} is not a GST rate (${GST_RATES.join(', ')})` };
    const hsn = get('hsn') || def?.hsn || '';

    const expiryDate = parseShopDate(get('expiry'));
    if (get('expiry') && !expiryDate) return { rowNo, error: `Expiry "${get('expiry')}" is not a date (use 31/03/2027 or 03/2027)` };
    const stock = num(get('stock')) ?? undefined; // blank = not known
    const min = num(get('min')) ?? 5;
    if (stock !== undefined && (!Number.isFinite(stock) || stock < 0)) return { rowNo, error: 'Opening stock is not a number' };
    if (!Number.isFinite(min) || min < 0) return { rowNo, error: 'Low stock alert is not a number' };

    return {
      rowNo,
      itemNo: num(get('itemNo')) || undefined,
      note: notes.join('; ') || undefined,
      input: {
        name, size: get('size') || null, category, expiryDate, unit, hsn, aliases: get('aliases') || null,
        gstRate: gst as GstRate, salePricePaise: toPaise(sale), purchasePricePaise: toPaise(purchase),
        openingStock: stock, minStockAlert: min,
      },
    };
  });
  return { rows, missing };
}

export default function ImportItems({ onClose, onDone }: Props) {
  const { t } = useT();
  const [file, setFile] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ProductImportResult | null>(null);
  const good = rows.filter((r) => r.input);

  const catName = (c: Category) => [en[`cat.${c}` as const], hi[`cat.${c}` as const]];

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setResult(null); setError(''); setRows([]); setFile(f.name);
    if (/\.xlsx?$/i.test(f.name)) return setError(t('imp.excel'));
    if (f.size > 5_000_000) return setError(t('imp.tooBig'));
    const { rows: parsed, missing } = toRows(parseCsv(await f.text()), catName);
    if (missing.length) return setError(`${t('imp.missingCols')}: ${missing.map((m) => (m === 'sale' ? 'Sale price' : 'Name')).join(', ')}`);
    if (!parsed.length) return setError(t('imp.empty'));
    if (parsed.length > 5000) return setError(t('imp.tooBig'));
    setRows(parsed);
  };

  const sample = () => {
    const url = URL.createObjectURL(new Blob(['﻿' + SAMPLE.join('\r\n') + '\r\n'], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'items-sample.csv' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const run = async () => {
    setBusy(true);
    try {
      setResult(await api<ProductImportResult>('product:import', good.map((r) => ({ rowNo: r.rowNo, itemNo: r.itemNo, input: r.input }))));
      setRows([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const close = () => (result?.added || result?.updated ? onDone() : onClose());

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal wide">
        <h2>{t('imp.title')}</h2>
        <div className="imp-body">
          <p className="muted">{t('imp.help')}</p>
          <div className="imp-actions">
            <label className="btn primary">
              <FileUp size={16} />{t('imp.choose')}
              <input type="file" accept=".csv,text/csv" hidden onChange={pick} />
            </label>
            <button type="button" className="btn" onClick={sample}><Download size={16} />{t('imp.sample')}</button>
            {file && <span className="muted">{file}</span>}
          </div>
          {error && <div className="error">{error}</div>}

          {result && (
            <div className="imp-result">
              <div className="ok-text"><CheckCircle2 size={16} /> {t('imp.added')}: {result.added}</div>
              {result.updated > 0 && <div className="ok-text"><CheckCircle2 size={16} /> {t('imp.updated')}: {result.updated}</div>}
              {result.skipped.length > 0 && (
                <>
                  <div className="bad-text"><TriangleAlert size={16} /> {t('imp.skipped')}: {result.skipped.length}</div>
                  <ul className="imp-skipped">
                    {result.skipped.map((s) => <li key={s.row}>{t('imp.row')} {s.row}: {s.name || '—'} · {s.reason}</li>)}
                  </ul>
                </>
              )}
            </div>
          )}

          {rows.length > 0 && (
            <>
              <div className="imp-count">
                <b>{good.length}</b> {t('imp.ready')}
                {rows.length - good.length > 0 && <span className="bad-text"> · {rows.length - good.length} {t('imp.withErrors')}</span>}
              </div>
              <div className="card imp-table">
                <table>
                  <thead>
                    <tr><th>{t('imp.row')}</th><th>{t('col.name')}</th><th>{t('f.category')}</th><th>{t('col.unit')}</th>
                      <th className="num">{t('col.price')}</th><th className="num">{t('col.gst')}</th><th className="num">{t('col.stock')}</th><th>{t('imp.check')}</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.rowNo} className={r.error ? 'imp-bad' : ''}>
                        <td className="muted">{r.rowNo}</td>
                        {r.input ? (
                          <>
                            <td>{itemLabel(r.input)}</td>
                            <td className="muted">{r.input.category ? t(`cat.${r.input.category}` as const) : '—'}</td>
                            <td className="muted">{r.input.unit}</td>
                            <td className="num">{(r.input.salePricePaise / 100).toFixed(2)}</td>
                            <td className="num">{r.input.gstRate}%</td>
                            <td className="num">{r.input.openingStock ?? '—'}</td>
                            <td className="hint">{r.note ?? 'OK'}</td>
                          </>
                        ) : (
                          <td colSpan={7} className="bad-text">{r.error}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={close}>{result ? t('f.done') : t('cancel')}</button>
          {rows.length > 0 && (
            <button type="button" className="btn primary" disabled={!good.length || busy} onClick={run}>
              <FileUp size={16} />{t('imp.import')} {good.length}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
