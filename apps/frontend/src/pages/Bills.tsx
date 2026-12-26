import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@bill/shared';
import type { Bill, BillListResult, ShopSettings } from '@bill/shared';
import { api } from '../api/client';
import { Eye, Ban } from 'lucide-react';
import { useT } from '../i18n';
import Receipt from '../components/Receipt';

const today = () => new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD, local

export default function Bills() {
  const { t } = useT();
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [udhaarOnly, setUdhaarOnly] = useState(false);
  const [data, setData] = useState<BillListResult>({ rows: [], total: 0 });
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [open, setOpen] = useState<Bill | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<BillListResult>('bill:list', { dateFrom: from, dateTo: to, limit: 200, paymentMode: udhaarOnly ? 'credit' : undefined })
      .then((d) => { setData(d); setError(''); })
      .catch((e: Error) => setError(e.message));
  }, [from, to, udhaarOnly]);

  useEffect(load, [load]);
  useEffect(() => { api<ShopSettings>('settings:get').then(setShop).catch(() => {}); }, []);

  const view = (id: number) => api<Bill>('bill:get', id).then(setOpen).catch((e: Error) => setError(e.message));
  const cancel = async (b: Bill) => {
    if (!confirm(t('bill.confirmCancel'))) return;
    try { setOpen(await api<Bill>('bill:cancel', b.id)); load(); } catch (e) { setError((e as Error).message); }
  };

  const sum = data.rows.filter((b) => b.status === 'active').reduce((s, b) => s + b.totalPaise, 0);

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>{t('bills.title')}</h1><p>{t('bills.subtitle')}</p></div>
        <div className="grand-mini">{formatINR(sum)}</div>
      </div>
      <div className="toolbar">
        <label className="muted">{t('bills.from')}</label>
        <input className="input date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="muted">{t('bills.to')}</label>
        <input className="input date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <button className={`chip${udhaarOnly ? ' on' : ''}`} onClick={() => setUdhaarOnly(!udhaarOnly)}>{t('udhar.billsOnly')}</button>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('col.billNo')}</th><th>{t('col.date')}</th><th>{t('bill.customer')}</th><th>{t('col.pay')}</th>
              <th className="num">{t('col.total')}</th><th>{t('col.status')}</th><th />
            </tr>
          </thead>
          <tbody>
            {data.rows.map((b) => (
              <tr key={b.id}>
                <td>{b.billNo}</td>
                <td className="muted">{b.billDate}</td>
                <td className="muted">{b.customerName ?? '—'}</td>
                <td>{b.paymentMode === 'credit' ? <span className="badge udhaar">{t('pay.credit')}</span> : <span className="muted">{t(`pay.${b.paymentMode}`)}</span>}</td>
                <td className="num">{formatINR(b.totalPaise)}</td>
                <td>{b.status === 'cancelled' && <span className="badge low">{t('bill.cancelled')}</span>}</td>
                <td className="num"><button className="btn link" onClick={() => view(b.id)}><Eye size={14} />{t('view')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && !error && <div className="empty">{t('dash.noBills')}</div>}
      </div>
      {open && shop && (
        <Receipt bill={open} shop={shop} onClose={() => setOpen(null)}>
          {open.status === 'active' && <button className="btn danger-outline" onClick={() => cancel(open)}><Ban size={16} />{t('bill.cancel')}</button>}
        </Receipt>
      )}
    </div>
  );
}
