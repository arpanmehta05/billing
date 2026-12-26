import { useCallback, useEffect, useState } from 'react';
import { formatINR, formatShopDate } from '@bill/shared';
import type { Supplier, SupplierListResult } from '@bill/shared';
import { BookOpen, Plus, Send } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import SupplierKhata from '../components/SupplierKhata';
import SupplierPaymentForm from '../components/SupplierPaymentForm';
import SupplierForm from '../components/SupplierForm';

/** Suppliers tab: the opposite of Udhaar. Who the shop has to pay, how much; open a khata; record "payment diya" */
export default function Suppliers() {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [sort, setSort] = useState<'balance' | 'name'>('balance');
  const [data, setData] = useState<SupplierListResult>({ rows: [], totalDuePaise: 0, dueCount: 0 });
  const [open, setOpen] = useState<number | null>(null);
  const [paying, setPaying] = useState<Supplier | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<SupplierListResult>('supplier:list', { search, dueOnly, sort, limit: 500 })
      .then((d) => { setData(d); setError(''); })
      .catch((e: Error) => setError(e.message));
  }, [search, dueOnly, sort]);
  useEffect(() => { const h = setTimeout(load, 150); return () => clearTimeout(h); }, [load]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('sup.title')}</h1>
          <p>{t('sup.subtitle')}</p>
        </div>
        <div className="head-actions">
          <div className="due-total">
            <span>{t('sup.totalToPay')} · {data.dueCount} {t('sup.suppliers')}</span>
            <b>{formatINR(data.totalDuePaise)}</b>
          </div>
        </div>
      </div>

      <div className="toolbar">
        <button className="btn primary" onClick={() => setAdding(true)}><Plus size={18} />{t('sup.add')}</button>
        <input className="input" placeholder={t('sup.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="seg">
          {(['balance', 'name'] as const).map((s) => (
            <button key={s} className={sort === s ? 'on' : ''} onClick={() => setSort(s)}>{t(`sup.sort.${s}` as const)}</button>
          ))}
        </div>
        <button className={`chip${dueOnly ? ' on' : ''}`} onClick={() => setDueOnly(!dueOnly)}>{t('sup.dueOnly')}</button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('pur.supplier')}</th><th className="num">{t('sup.toPay')}</th>
              <th>{t('sup.lastPurchase')}</th><th>{t('sup.lastPaid')}</th><th className="num">{t('col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((s) => (
              <tr key={s.id} className="clickable" onClick={() => setOpen(s.id)}>
                <td>{s.name}<div className="hint">{[s.phone, s.gstin].filter(Boolean).join(' · ') || '—'}</div></td>
                <td className="num">
                  <b className={s.balancePaise > 0 ? 'due-amt' : s.balancePaise < 0 ? 'ok-text' : 'muted'}>{formatINR(Math.abs(s.balancePaise))}</b>
                  {s.balancePaise < 0 && <div className="hint ok-text">{t('udhar.advance')}</div>}
                </td>
                <td className="muted">{s.lastPurchaseOn ? formatShopDate(s.lastPurchaseOn) : '—'}</td>
                <td className="muted">{s.lastPaymentOn ? formatShopDate(s.lastPaymentOn) : '—'}</td>
                <td className="num nowrap" onClick={(e) => e.stopPropagation()}>
                  {s.balancePaise > 0 && <button className="btn link" onClick={() => setPaying(s)}><Send size={14} />{t('sup.payDiya')}</button>}
                  <button className="btn link" onClick={() => setOpen(s.id)}><BookOpen size={14} />{t('udhar.khata')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && !error && <div className="empty">{search ? t('udhar.noMatch') : dueOnly ? t('sup.noneDue') : t('sup.none')}</div>}
      </div>

      {open !== null && <SupplierKhata supplierId={open} onClose={() => setOpen(null)} onChanged={load} />}
      {paying && <SupplierPaymentForm supplier={paying} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); load(); }} />}
      {adding && <SupplierForm onClose={() => setAdding(false)} onSaved={(s) => { setAdding(false); load(); setOpen(s.id); }} />}
    </div>
  );
}
