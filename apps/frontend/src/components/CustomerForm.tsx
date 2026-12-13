import { useState, type FormEvent } from 'react';
import { fromPaise, toPaise } from '@bill/shared';
import type { Customer } from '@bill/shared';
import { Save } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

/** add / edit a customer; opening balance = udhaar carried over from the old diary */
export default function CustomerForm({ customer: c, onClose, onSaved }: { customer?: Customer; onClose: () => void; onSaved: (c: Customer) => void }) {
  const { t } = useT();
  const [name, setName] = useState(c?.name ?? '');
  const [phone, setPhone] = useState(c?.phone ?? '');
  const [address, setAddress] = useState(c?.address ?? '');
  const [gstin, setGstin] = useState(c?.gstin ?? '');
  const [opening, setOpening] = useState(c?.openingBalancePaise ? fromPaise(c.openingBalancePaise) : '');
  const [notes, setNotes] = useState(c?.notes ?? '');
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input = { name, phone, address, gstin, state: c?.state ?? null, notes, openingBalancePaise: opening ? toPaise(opening) : 0 };
    try {
      onSaved(c ? await api<Customer>('customer:update', { id: c.id, input }) : await api<Customer>('customer:create', input));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <h2>{c ? t('cust.edit') : t('cust.add')}</h2>
        <div className="form">
          {error && <div className="error full">{error}</div>}
          <div className="field">
            <label>{t('bill.customer')}</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
          </div>
          <div className="field">
            <label>{t('bill.phone')}</label>
            <input className="input" value={phone} inputMode="tel" maxLength={16} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="field full">
            <label>{t('bill.address')}</label>
            <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="field">
            <label>{t('bill.gstin')}</label>
            <input className="input" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder={t('f.optional')} />
          </div>
          <div className="field">
            <label>{t('cust.opening')}</label>
            <input className="input" type="number" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
            <div className="hint">{t('cust.openingHint')}</div>
          </div>
          <div className="field full">
            <label>{t('cust.notes')}</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('cust.notesPh')} />
          </div>
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="btn primary"><Save size={16} />{t('save')}</button>
        </div>
      </form>
    </div>
  );
}
