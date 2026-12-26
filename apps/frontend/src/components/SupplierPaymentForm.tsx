import { useState, type FormEvent } from 'react';
import { RECEIPT_MODES, formatINR, toPaise, todayIso } from '@bill/shared';
import type { ReceiptMode, Supplier } from '@bill/shared';
import { ChevronDown, PackagePlus, Send } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

/** "Paise diye": money paid to a supplier, full or part. goods: "Saman liya", goods taken on credit; only the amount. */
export default function SupplierPaymentForm({ supplier, goods, onClose, onSaved }: { supplier: Supplier; goods?: boolean; onClose: () => void; onSaved: (s: Supplier) => void }) {
  const { t } = useT();
  const due = goods ? 0 : Math.max(supplier.balancePaise, 0);
  const [more, setMore] = useState(false);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<ReceiptMode>('cash');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const paise = Number(amount) > 0 ? toPaise(amount) : 0;
  const after = supplier.balancePaise + (goods ? paise : -paise);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!paise || busy) return;
    setBusy(true);
    try {
      onSaved(goods
        ? await api<Supplier>('supplier:goods', { supplierId: supplier.id, amountPaise: paise, takenOn: date, note })
        : await api<Supplier>('supplier:pay', { supplierId: supplier.id, amountPaise: paise, mode, paidOn: date, note }));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal pay-modal" onSubmit={submit}>
        <h2>{t(goods ? 'sup.goods' : 'sup.payDiya')}: {supplier.name}</h2>
        <div className="form">
          {error && <div className="error full">{error}</div>}
          <div className="full pay-due">
            <span className="muted">{t('sup.toPay')}</span>
            <b className={supplier.balancePaise > 0 ? 'due-amt' : ''}>{formatINR(supplier.balancePaise)}</b>
          </div>
          <div className="field full">
            <label>{t(goods ? 'sup.goodsAmount' : 'sup.amountPaid')}</label>
            <div className="amt-row">
              <input className="input big-amt" type="number" min="0.01" step="0.01" value={amount} autoFocus required
                onChange={(e) => setAmount(e.target.value)} placeholder="0" />
              {due > 0 && <button type="button" className="btn" onClick={() => setAmount((due / 100).toFixed(2))}>{t('udhar.full')} {formatINR(due)}</button>}
            </div>
            {paise > 0 && (
              <div className={`hint ${after < 0 ? 'ok-text' : ''}`}>
                {after > 0 ? `${t('sup.stillToPay')}: ${formatINR(after)}` : after === 0 ? t('sup.cleared') : `${t('udhar.advance')}: ${formatINR(-after)}`}
              </div>
            )}
          </div>
          {!goods && <div className="field full">
            <label>{t('sup.paidBy')}</label>
            <div className="chips">
              {RECEIPT_MODES.map((m) => (
                <button key={m} type="button" className={`chip${mode === m ? ' on' : ''}`} onClick={() => setMode(m)}>{t(`rmode.${m}` as const)}</button>
              ))}
            </div>
            {mode === 'cash' && <div className="hint">{t('sup.cashHint')}</div>}
          </div>}
          {!more ? (
            <button type="button" className="btn link more full" onClick={() => setMore(true)}><ChevronDown size={16} />{t('sup.moreEntry')}</button>
          ) : (<>
          <div className="field">
            <label>{t('col.date')}</label>
            <input className="input" type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="field">
            <label>{t('udhar.note')}</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t(goods ? 'sup.goodsNotePh' : 'sup.notePh')} />
          </div>
          </>)}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="btn primary" disabled={!paise || busy}>{goods ? <PackagePlus size={16} /> : <Send size={16} />}{t('save')}</button>
        </div>
      </form>
    </div>
  );
}
