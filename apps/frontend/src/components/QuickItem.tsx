import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { GST_RATES, UNITS, toPaise } from '@bill/shared';
import type { GstRate, Product, ProductInput, Unit } from '@bill/shared';
import { Check, X } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

interface Props {
  /** what was typed in the search box: becomes the item name (or the barcode, if it is a long number) */
  typed: string;
  /** GST is asked only when it will be charged on this bill */
  askGst: boolean;
  /** stockKnown = the shop also typed how many it has */
  onAdded: (p: Product, qty: number, stockKnown: boolean) => void;
  onClose: () => void;
}

/**
 * New item from the bill itself: the customer is waiting, so only price and quantity are asked.
 * The item is saved in Items straight away and goes on the bill. Enter moves to the next box; Enter in quantity adds it.
 */
export default function QuickItem({ typed, askGst, onAdded, onClose }: Props) {
  const { t } = useT();
  const isCode = /^\d{8,}$/.test(typed);
  const [name, setName] = useState(isCode ? '' : typed);
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState<Unit>('pcs');
  // almost everything in a hardware / sanitary shop is 18%
  const [gst, setGst] = useState<GstRate>(18);
  const [stock, setStock] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  useEffect(() => { (isCode ? nameRef : priceRef).current?.focus(); }, [isCode]);

  const ok = name.trim() !== '' && Number(price) > 0 && Number(qty) > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok || busy) return;
    const input: ProductInput = {
      name, barcode: isCode ? typed : null, unit, salePricePaise: toPaise(price), purchasePricePaise: 0,
      minStockAlert: 5, gstRate: askGst ? gst : 0, openingStock: Number(stock || 0),
    };
    setBusy(true);
    try {
      onAdded(await api<Product>('product:create', input), Number(qty), stock.trim() !== '');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
    if (e.key !== 'Enter') return;
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); return; } // Ctrl+Enter = save bill, not while this is open
    const next = e.target === nameRef.current ? priceRef : e.target === priceRef.current ? qtyRef : null;
    if (!next) return; // any other box: the form is submitted
    e.preventDefault();
    next.current?.focus();
    next.current?.select();
  };

  return (
    <form className="quick" onSubmit={submit} onKeyDown={onKey} aria-label={t('quick.title')}>
      <div className="quick-head">
        <div><b>{t('quick.title')}</b><span>{t('quick.desc')}</span></div>
        <button type="button" className="btn link" onClick={onClose} aria-label={t('cancel')} title={t('cancel')}><X size={18} /></button>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="quick-row">
        <div className="field quick-name">
          <label htmlFor="q-name">{t('f.name')}</label>
          <input id="q-name" ref={nameRef} className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
        <div className="field">
          <label htmlFor="q-price">{t('quick.price')}</label>
          <input id="q-price" ref={priceRef} className="input" type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="q-qty">{t('quick.qty')}</label>
          <input id="q-qty" ref={qtyRef} className="input" type="number" min="0" step="any" value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="q-unit">{t('f.unit')}</label>
          <select id="q-unit" className="select" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {UNITS.map((u) => <option key={u} value={u}>{t(`unit.${u}` as const)}</option>)}
          </select>
        </div>
      </div>
      <div className="quick-row quick-end">
        {askGst && (
          <div className="field">
            <label htmlFor="q-gst">{t('f.gst')}</label>
            <select id="q-gst" className="select" value={gst} onChange={(e) => setGst(Number(e.target.value) as GstRate)}>
              {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="q-stock">{t('quick.stock')}</label>
          <input id="q-stock" className="input" type="number" min="0" step="any" value={stock} placeholder={t('quick.stockPh')} onChange={(e) => setStock(e.target.value)} />
        </div>
        <button className="btn primary quick-add" disabled={!ok || busy}><Check size={18} />{t('quick.add')}</button>
      </div>
    </form>
  );
}
