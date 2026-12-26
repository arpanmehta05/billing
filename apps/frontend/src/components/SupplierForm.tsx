import { useState, type FormEvent } from 'react';
import { fromPaise, toPaise } from '@bill/shared';
import type { Supplier } from '@bill/shared';
import { ChevronDown, Save } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

/** add / edit a supplier; opening balance = what the shop already owed them before the app */
export default function SupplierForm({ supplier: s, onClose, onSaved }: { supplier?: Supplier; onClose: () => void; onSaved: (s: Supplier) => void }) {
  const { t } = useT();
  const [name, setName] = useState(s?.name ?? '');
  const [phone, setPhone] = useState(s?.phone ?? '');
  const [address, setAddress] = useState(s?.address ?? '');
  const [gstin, setGstin] = useState(s?.gstin ?? '');
  const [opening, setOpening] = useState(s?.openingBalancePaise ? fromPaise(s.openingBalancePaise) : '');
  const [notes, setNotes] = useState(s?.notes ?? '');
  const [more, setMore] = useState(!!(s?.gstin || s?.notes));
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const input = { name, phone, address, gstin, notes, openingBalancePaise: opening ? toPaise(opening) : 0 };
    try {
      onSaved(s ? await api<Supplier>('supplier:update', { id: s.id, input }) : await api<Supplier>('supplier:create', input));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <h2>{s ? t('sup.edit') : t('sup.add')}</h2>
        <div className="form">
          {error && <div className="error full">{error}</div>}
          <div className="field">
            <label>{t('pur.supplier')}</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
          </div>
          <div className="field">
            <label>{t('bill.phone')}</label>
            <input className="input" value={phone} inputMode="tel" maxLength={16} onChange={(e) => setPhone(e.target.value)} placeholder={t('f.optional')} />
          </div>
          <div className="field full">
            <label>{t('sup.opening')}</label>
            <input className="input" type="number" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
            <div className="hint">{t('sup.openingHint')}</div>
          </div>
          <div className="field full">
            <label>{t('bill.address')}</label>
            <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('f.optional')} />
          </div>
          {!more ? (
            <button type="button" className="btn link more full" onClick={() => setMore(true)}><ChevronDown size={16} />{t('sup.more')}</button>
          ) : (
            <>
              <div className="field full">
                <label>{t('bill.gstin')}</label>
                <input className="input" value={gstin} maxLength={15} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder={t('f.optional')} />
              </div>
              <div className="field full">
                <label>{t('cust.notes')}</label>
                <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('sup.notesPh')} />
              </div>
            </>
          )}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="btn primary"><Save size={16} />{t('save')}</button>
        </div>
      </form>
    </div>
  );
}
