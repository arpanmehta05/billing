import { useState, type FormEvent } from 'react';
import { RECEIPT_MODES, formatINR, toPaise, todayIso } from '@bill/shared';
import type { Customer, ReceiptMode } from '@bill/shared';
import { HandCoins } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

/** "Payment mila": money received against udhaar, full or part */
export default function PaymentForm({ customer, onClose, onSaved }: { customer: Customer; onClose: () => void; onSaved: (c: Customer) => void }) {
  const { t } = useT();
  const due = Math.max(customer.balancePaise, 0);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<ReceiptMode>('cash');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const paise = Number(amount) > 0 ? toPaise(amount) : 0;
  const after = customer.balancePaise - paise;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!paise || busy) return;
    setBusy(true);
    try {
      onSaved(await api<Customer>('customer:pay', { customerId: customer.id, amountPaise: paise, mode, paidOn: date, note }));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal pay-modal" onSubmit={submit}>
        <h2>{t('udhar.payTitle')}: {customer.name}</h2>
        <div className="form">
          {error && <div className="error full">{error}</div>}
          <div className="full pay-due">
            <span className="muted">{t('udhar.balance')}</span>
            <b className={customer.balancePaise > 0 ? 'due-amt' : ''}>{formatINR(customer.balancePaise)}</b>
          </div>
          <div className="field full">
            <label>{t('udhar.amount')}</label>
            <div className="amt-row">
              <input className="input big-amt" type="number" min="0.01" step="0.01" value={amount} autoFocus required
                onChange={(e) => setAmount(e.target.value)} placeholder="0" />
              {due > 0 && (
                <button type="button" className="btn" onClick={() => setAmount((due / 100).toFixed(2))}>{t('udhar.full')} {formatINR(due)}</button>
              )}
            </div>
            {paise > 0 && (
              <div className={`hint ${after < 0 ? 'ok-text' : ''}`}>
                {after > 0 ? `${t('udhar.left')}: ${formatINR(after)}` : after === 0 ? t('udhar.cleared') : `${t('udhar.advance')}: ${formatINR(-after)}`}
              </div>
            )}
          </div>
          <div className="field full">
            <label>{t('udhar.mode')}</label>
            <div className="chips">
              {RECEIPT_MODES.map((m) => (
                <button key={m} type="button" className={`chip${mode === m ? ' on' : ''}`} onClick={() => setMode(m)}>{t(`rmode.${m}` as const)}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>{t('col.date')}</label>
            <input className="input" type="date" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="field">
            <label>{t('udhar.note')}</label>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('udhar.notePh')} />
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="btn primary" disabled={!paise || busy}><HandCoins size={16} />{t('udhar.saveReceived')}</button>
        </div>
      </form>
    </div>
  );
}
