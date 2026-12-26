import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CATEGORIES, CATEGORY_DEFAULTS, GST_RATES, UNITS, effectiveScheme, fromPaise, itemLabel, sameName, searchWords, toPaise, todayIso } from '@bill/shared';
import type { Category, GstRate, Product, ProductInput, ProductListResult, ShopSettings, Unit } from '@bill/shared';
import { api } from '../api/client';
import { Save, TriangleAlert, CopyPlus, CheckCircle2, ChevronDown } from 'lucide-react';
import { useT } from '../i18n';
import ExpiryTag from './ExpiryTag';
import Picker from './Picker';

interface Props {
  product?: Product;
  onClose: () => void;
  onSaved: () => void;
}

/** Four boxes are enough to sell an item: name, price, unit, stock. The rest waits behind "More details". */
export default function ItemForm({ product: p, onClose, onSaved }: Props) {
  const { t } = useT();
  const [name, setName] = useState(p?.name ?? '');
  const [size, setSize] = useState(p?.size ?? '');
  const [category, setCategory] = useState<Category | ''>(p?.category ?? '');
  const [barcode, setBarcode] = useState(p?.barcode ?? '');
  const [hsn, setHsn] = useState(p?.hsn ?? '');
  const [unit, setUnit] = useState<Unit>(p?.unit ?? 'pcs');
  const [sale, setSale] = useState(p ? fromPaise(p.salePricePaise) : '');
  const [purchase, setPurchase] = useState(p ? fromPaise(p.purchasePricePaise) : '');
  const [gst, setGst] = useState<GstRate>(p?.gstRate ?? 0);
  const [minStock, setMinStock] = useState(String(p?.minStockAlert ?? 5));
  const [opening, setOpening] = useState('');
  const [stock, setStock] = useState(String(p?.currentStock ?? 0));
  const [aliases, setAliases] = useState(p?.aliases ?? '');
  const [expiry, setExpiry] = useState(p?.expiryDate ?? '');
  const [similar, setSimilar] = useState<Product[]>([]);
  const [error, setError] = useState('');
  /** items added in this sitting with "Save + next size", shown as a list so the shop sees what went in */
  const [addedNow, setAddedNow] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  /** the shop charges GST: the rate changes the bill, so it is never hidden */
  const [taxed, setTaxed] = useState(false);
  const gstTouched = useRef(!!p);
  const sizeRef = useRef<HTMLInputElement>(null);
  const nextSize = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    api<ShopSettings>('settings:get').then((shop) => {
      if (effectiveScheme(shop, todayIso()) !== 'regular') return;
      setTaxed(true);
      if (!gstTouched.current) setGst(18); // almost everything in a hardware / sanitary shop
    }).catch(() => {}); // the form still works: GST is under "More details"
  }, []);

  // while typing the name: show items that already look like it, so the same item isn't added twice
  useEffect(() => {
    if (searchWords(name).length === 0) { setSimilar([]); return; }
    const h = setTimeout(() => {
      api<ProductListResult>('product:list', { search: name, limit: 8, excludeId: p?.id })
        .then((r) => setSimilar(r.rows)).catch(() => setSimilar([]));
    }, 200);
    return () => clearTimeout(h);
  }, [name, p?.id, addedNow.length]);
  const label = itemLabel({ name, size: size.trim() || null });
  const duplicate = similar.find((x) => sameName(itemLabel(x), label));

  /** picking a category fills its usual HSN and GST, unless the shop already typed its own */
  const pickCategory = (c: Category | '') => {
    const before = category ? CATEGORY_DEFAULTS[category] : null;
    const after = c ? CATEGORY_DEFAULTS[c] : null;
    if (after?.hsn && (!hsn.trim() || hsn === before?.hsn)) setHsn(after.hsn);
    if (after?.gst != null && (!gstTouched.current || gst === 0 || gst === before?.gst)) setGst(after.gst);
    setCategory(c);
  };
  const suggested = category ? CATEGORY_DEFAULTS[category] : null;
  const usingSuggestion = !!suggested?.hsn && hsn === suggested.hsn && gst === suggested.gst;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const again = nextSize.current;
    nextSize.current = false;
    if (busy || duplicate) return;
    const input: ProductInput = {
      name, size, category: category || null, expiryDate: expiry || null, barcode, hsn, unit, gstRate: gst, aliases,
      salePricePaise: toPaise(sale || 0),
      purchasePricePaise: toPaise(purchase || 0),
      minStockAlert: Number(minStock),
      openingStock: Number(opening),
      // only when it was really changed: a bill made meanwhile must not be undone by saving an old number
      ...(p && stock.trim() !== '' && Number(stock) !== p.currentStock && { countedStock: Number(stock) }),
    };
    setBusy(true);
    try {
      if (p) await api('product:update', { id: p.id, input });
      else await api('product:create', input);
      setError('');
      if (!again) return onSaved();
      // same item, next size: keep name, category, unit, GST, HSN, aliases; clear what changes per size
      setAddedNow((a) => [...a, label]);
      setSize(''); setSale(''); setPurchase(''); setOpening(''); setBarcode(''); setExpiry('');
      sizeRef.current?.focus();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const close = () => (addedNow.length ? onSaved() : onClose());

  const gstField = (
    <div className="field">
      <label>{t('f.gst')}</label>
      <Picker label={t('f.gst')} value={gst} onChange={(g) => { gstTouched.current = true; setGst(g); }} columns={4}
        options={GST_RATES.map((r) => ({ value: r, label: `${r}%` }))} />
    </div>
  );

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form ref={formRef} className="modal" onSubmit={submit}>
        <h2>{p ? t('editItem') : t('newItem')}</h2>
        <div className="form">
          {error && <div className="error full">{error}</div>}
          {addedNow.length > 0 && (
            <div className="added-now full">
              <CheckCircle2 size={15} /> {t('f.addedNow')}: {addedNow.join(' · ')}
            </div>
          )}
          <div className="field full">
            <label>{t('f.name')}</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus required
              placeholder="Kohni 3/4" aria-invalid={!!duplicate} autoComplete="off" spellCheck={false} />
          </div>
          {(more || p?.size) && (
            <div className="field full">
              <label>{t('f.size')}</label>
              <input ref={sizeRef} className="input" value={size} onChange={(e) => setSize(e.target.value)} maxLength={30}
                placeholder={'3/4", 4L, 20 kg'} aria-invalid={!!duplicate} autoComplete="off" spellCheck={false} />
            </div>
          )}
          <div className="full name-check">
            {duplicate ? (
              <div className="hint bad"><TriangleAlert size={13} /> {t('f.dupName')}: {itemLabel(duplicate)}</div>
            ) : similar.length > 0 && (
              <div className="similar">
                <span>{t('f.similar')}</span>
                {similar.map((x) => <span key={x.id} className="similar-chip">{itemLabel(x)} <small>{x.currentStock} {x.unit}</small></span>)}
              </div>
            )}
          </div>
          <div className="field">
            <label>{t('quick.price')}</label>
            <input className="input" type="number" min="0" step="0.01" value={sale} onChange={(e) => setSale(e.target.value)} required />
          </div>
          <div className="field">
            <label>{t('f.unit')}</label>
            <Picker label={t('f.unit')} value={unit} onChange={setUnit} columns={3}
              options={UNITS.map((u) => ({ value: u, label: t(`unit.${u}` as const) }))} />
          </div>
          <div className="field">
            {p ? (
              <>
                <label>{t('f.currentStock')}</label>
                <input className="input" type="number" min={Math.min(0, p.currentStock)} step="any" value={stock} aria-label={t('f.currentStock')} onChange={(e) => setStock(e.target.value)} />
                <div className="hint">{t('f.stockNote')}</div>
              </>
            ) : (
              <>
                <label>{t('quick.stock')}</label>
                <input className="input" type="number" min="0" step="any" value={opening} placeholder={t('quick.stockPh')} onChange={(e) => setOpening(e.target.value)} />
              </>
            )}
          </div>
          {taxed && gstField}
          {!more ? (
            <button type="button" className="btn link more full" onClick={() => setMore(true)}><ChevronDown size={16} />{t('f.more')}</button>
          ) : (
            <>
              <div className="field">
                <label>{t('f.category')}</label>
                <Picker<Category | ''> label={t('f.category')} value={category} onChange={pickCategory} columns={2}
                  options={[{ value: '', label: t('cat.none') }, ...CATEGORIES.map((c) => ({ value: c, label: t(`cat.${c}` as const) }))]} />
              </div>
              <div className="field">
                <label>{t('f.purchasePrice')}</label>
                <input className="input" type="number" min="0" step="0.01" value={purchase} onChange={(e) => setPurchase(e.target.value)} />
              </div>
              <div className="field">
                <label>{t('f.hsn')}</label>
                <input className="input" value={hsn} onChange={(e) => setHsn(e.target.value)} />
              </div>
              {!taxed && gstField}
              {usingSuggestion && <div className="hint full">{t('f.suggestedTax')}</div>}
              <div className="field full">
                <label>{t('f.aliases')}</label>
                <input className="input" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="kohni, mod" spellCheck={false} />
                <div className="hint">{t('f.aliasesHint')}</div>
              </div>
              <div className="field">
                <label>{t('f.minStock')}</label>
                <input className="input" type="number" min="0" step="any" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
              </div>
              <div className="field">
                <label>{t('exp.field')}</label>
                <input className="input" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
                <div className="hint">{expiry ? <ExpiryTag date={expiry} always /> : t('exp.fieldHint')}</div>
              </div>
              <div className="field">
                <label>{t('f.barcode')}</label>
                <input className="input" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder={t('f.optional')} />
              </div>
            </>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={close}>{addedNow.length ? t('f.done') : t('cancel')}</button>
          {!p && more && (
            // type=button: Enter in a field must do a plain Save, not this
            <button type="button" className="btn" disabled={!!duplicate || busy}
              onClick={() => { nextSize.current = true; formRef.current?.requestSubmit(); }}
              title={t('f.nextSizeHint')}>
              <CopyPlus size={16} />{t('f.saveNext')}
            </button>
          )}
          <button type="submit" className="btn primary" disabled={!!duplicate || busy}><Save size={16} />{t('save')}</button>
        </div>
      </form>
    </div>
  );
}
