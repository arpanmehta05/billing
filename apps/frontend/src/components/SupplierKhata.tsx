import { useCallback, useEffect, useState } from 'react';
import { formatINR, formatShopDate } from '@bill/shared';
import type { LedgerEntry, Supplier, SupplierLedger } from '@bill/shared';
import { Pencil, Send, Undo2, X } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import SupplierPaymentForm from './SupplierPaymentForm';
import SupplierForm from './SupplierForm';

/** one supplier's khata: purchases on credit add, payments reduce; balance = still to pay */
export default function SupplierKhata({ supplierId, onClose, onChanged }: { supplierId: number; onClose: () => void; onChanged: () => void }) {
  const { t } = useT();
  const [ledger, setLedger] = useState<SupplierLedger | null>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    api<SupplierLedger>('supplier:ledger', supplierId).then(setLedger).catch((e: Error) => setError(e.message));
  }, [supplierId]);
  useEffect(load, [load]);
  const changed = () => { load(); onChanged(); };

  const describe = (e: LedgerEntry) => {
    if (e.kind === 'opening') return t('sup.openingLine');
    if (e.kind === 'purchase') return `${t('sup.purchaseLine')} ${e.ref}`;
    const [mode, extra] = e.ref.split(' · ');
    const m = t(`rmode.${mode}` as 'rmode.cash');
    return `${t('sup.paidLine')} (${m})${extra === '@purchase' ? ` · ${t('sup.withPurchase')}` : extra ? ` · ${extra}` : ''}`;
  };
  const undo = async (e: LedgerEntry) => {
    if (!confirm(`${t('udhar.confirmUndo')} ${formatINR(e.creditPaise)}?`)) return;
    try { await api<Supplier>('supplier:cancelPayment', e.id); changed(); } catch (err) { setError((err as Error).message); }
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !paying && !editing) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [paying, editing, onClose]);

  const s = ledger?.supplier;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide khata">
        <div className="khata-head">
          <div>
            <h2>{s?.name ?? '…'}</h2>
            {s && <div className="muted">{[s.phone, s.gstin, s.address].filter(Boolean).join(' · ') || '—'}</div>}
          </div>
          {s && (
            <div className="khata-bal">
              <span className="muted">{s.balancePaise >= 0 ? t('sup.toPay') : t('udhar.advance')}</span>
              <b className={s.balancePaise > 0 ? 'due-amt' : 'ok-text'}>{formatINR(Math.abs(s.balancePaise))}</b>
            </div>
          )}
          <button className="btn icon" onClick={onClose} aria-label={t('close')}><X size={18} /></button>
        </div>
        {s && (
          <div className="khata-actions">
            <button className="btn primary" onClick={() => setPaying(true)}><Send size={16} />{t('sup.payDiya')}</button>
            <button className="btn" onClick={() => setEditing(true)}><Pencil size={16} />{t('sup.edit')}</button>
          </div>
        )}
        {error && <div className="error khata-err">{error}</div>}
        <div className="khata-body">
          <table>
            <thead>
              <tr>
                <th>{t('col.date')}</th><th>{t('udhar.details')}</th><th className="num">{t('sup.debit')}</th>
                <th className="num">{t('sup.credit')}</th><th className="num">{t('sup.toPay')}</th><th />
              </tr>
            </thead>
            <tbody>
              {ledger?.entries.map((e) => (
                <tr key={`${e.kind}${e.id}`} className={e.cancelled ? 'struck' : ''}>
                  <td className="muted">{e.date ? formatShopDate(e.date) : '—'}</td>
                  <td>{describe(e)}{e.cancelled && <span className="badge low">{t('bill.cancelled')}</span>}</td>
                  <td className="num">{e.debitPaise ? formatINR(e.debitPaise) : ''}</td>
                  <td className="num ok-text">{e.creditPaise ? formatINR(e.creditPaise) : ''}</td>
                  <td className="num"><b>{formatINR(e.balancePaise)}</b></td>
                  <td className="num">
                    {e.kind === 'payment' && !e.cancelled && (
                      <button className="btn link danger" title={t('udhar.undoHint')} onClick={() => undo(e)}><Undo2 size={14} />{t('udhar.undo')}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {ledger && ledger.entries.length === 0 && <div className="empty">{t('sup.noEntries')}</div>}
        </div>
      </div>
      {paying && s && <SupplierPaymentForm supplier={s} onClose={() => setPaying(false)} onSaved={() => { setPaying(false); changed(); }} />}
      {editing && s && <SupplierForm supplier={s} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); changed(); }} />}
    </div>
  );
}
