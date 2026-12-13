import { useEffect, useRef, useState } from 'react';
import { calcBill, formatINR, itemLabel, fromPaise, isInterstate, toPaise } from '@bill/shared';
import type { Product, Purchase, ShopSettings } from '@bill/shared';
import { api } from '../api/client';
import { useT } from '../i18n';
import { Trash2 } from 'lucide-react';
import ItemSearch from './ItemSearch';

interface Line { productId: number; name: string; unit: string; gstRate: number; qty: number; cost: string; expiry: string }

/** qty that brings stock back to twice the alert level (at least 1): a starting point the shop can change */
const reorderQty = (p: Product) => Math.max(1, Math.ceil(p.minStockAlert * 2 - p.currentStock));
const toLine = (p: Product, qty = 1): Line => ({ productId: p.id, name: itemLabel(p), unit: p.unit, gstRate: p.gstRate, qty, cost: p.purchasePricePaise ? fromPaise(p.purchasePricePaise) : '', expiry: '' });

export default function PurchaseForm({ shop, onClose, onSaved, initial }: { shop: ShopSettings; onClose: () => void; onSaved: () => void; initial?: Product[] }) {
  const { t } = useT();
  const [supplier, setSupplier] = useState('');
  const [gstin, setGstin] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [date, setDate] = useState(new Date().toLocaleDateString('sv-SE'));
  const [lines, setLines] = useState<Line[]>(() => (initial ?? []).map((p) => toLine(p, reorderQty(p))));
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const qtyRefs = useRef(new Map<number, HTMLInputElement>());
  const [focusLine, setFocusLine] = useState<{ id: number } | null>(null);
  useEffect(() => {
    if (!focusLine) return;
    const el = qtyRefs.current.get(focusLine.id);
    if (!el) return; // row not drawn yet: try again on the next render
    el.focus(); el.select();
    setFocusLine(null); // once only, or typing in the cart would keep re-selecting this box
  }, [focusLine, lines]);

  const add = (p: Product) => {
    setLines((c) =>
      c.some((l) => l.productId === p.id)
        ? c.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + 1 } : l))
        : [...c, toLine(p)],
    );
    setError('');
    setFocusLine({ id: p.id }); // new object each time, so adding the same item again refocuses
  };

  const regular = shop.scheme === 'regular';
  const igst = regular && isInterstate(shop.gstin, gstin);
  const totals = calcBill(
    lines.map((l) => ({ qty: l.qty, pricePaise: toPaise(l.cost || 0), gstRate: l.gstRate })),
    { inclusive: false, applyTax: regular, interstate: igst },
  );
  const tax = totals.cgstPaise + totals.sgstPaise + totals.igstPaise;
  const grand = totals.grandTotalPaise - totals.roundOffPaise;
  const canSave = lines.length > 0 && supplier.trim() !== '' && lines.every((l) => l.qty > 0);

  const save = async () => {
    try {
      await api<Purchase>('stock:purchase', {
        supplierName: supplier, supplierGstin: gstin, invoiceNo, invoiceDate: date,
        items: lines.map((l) => ({ productId: l.productId, qty: l.qty, costPaise: toPaise(l.cost || 0), expiryDate: l.expiry || null })),
      });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide">
        <h2>{t('pur.newTitle')}</h2>
        <div className="form four">
          {error && <div className="error full">{error}</div>}
          <div className="field">
            <label>{t('pur.supplier')}</label>
            <input className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)} autoFocus />
          </div>
          <div className="field">
            <label>{t('pur.supplierGstin')}</label>
            <input className="input" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} />
          </div>
          <div className="field">
            <label>{t('pur.invoiceNo')}</label>
            <input className="input" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
          </div>
          <div className="field">
            <label>{t('pur.date')}</label>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="field full">
            <ItemSearch inputRef={input} price="purchase" placeholder={t('pur.search')} onPick={add} />
          </div>
          <div className="full card">
            <table>
              <thead>
                <tr><th>{t('col.name')}</th><th className="num">{t('col.qty')}</th><th className="num">{t('col.cost')}</th><th>{t('exp.col')}</th><th className="num">{t('col.amount')}</th><th /></tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={l.productId}>
                    <td>{l.name}<div className="muted hint">{l.gstRate}% GST · {l.unit}</div></td>
                    <td className="num">
                      <input className="input qty" type="number" min="0" step="any" value={l.qty}
                        ref={(el) => { if (el) qtyRefs.current.set(l.productId, el); else qtyRefs.current.delete(l.productId); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); input.current?.focus(); } }}
                        onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)))} />
                    </td>
                    <td className="num">
                      <input className="input qty" type="number" min="0" step="0.01" value={l.cost}
                        onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} />
                    </td>
                    <td>
                      <input className="input exp-input" type="date" value={l.expiry} title={t('exp.colHint')}
                        onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, expiry: e.target.value } : x)))} />
                    </td>
                    <td className="num">{formatINR(totals.lines[i].taxablePaise)}</td>
                    <td className="num">
                      <button type="button" className="btn link danger icon-only" aria-label={t('delete')} title={t('delete')} onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lines.length === 0 && <div className="empty">{t('pur.noLines')}</div>}
          </div>
          <div className="full pur-totals">
            <div className="r-row"><span className="muted">{t('bill.taxable')}</span><span>{formatINR(totals.taxablePaise)}</span></div>
            {regular && <div className="r-row"><span className="muted">{t('pur.tax')} {igst ? '(IGST)' : '(CGST+SGST)'}</span><span>{formatINR(tax)}</span></div>}
            <div className="grand"><span>{t('bill.total')}</span><span>{formatINR(grand)}</span></div>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>{t('cancel')}</button>
          <button className="btn primary" disabled={!canSave} onClick={save}>{t('pur.save')}</button>
        </div>
      </div>
    </div>
  );
}
