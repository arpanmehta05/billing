import { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@bill/shared';
import type { Purchase, PurchaseListResult, ShopSettings } from '@bill/shared';
import { api } from '../api/client';
import { ArrowLeft, Eye, Plus } from 'lucide-react';
import { useT } from '../i18n';
import PurchaseForm from '../components/PurchaseForm';

const today = () => new Date().toLocaleDateString('sv-SE');
const monthStart = () => today().slice(0, 8) + '01';

/** full purchase bills with items, cost and GST: for shops that claim input credit. Everyday use is the order list. */
export default function Purchases({ onBack }: { onBack: () => void }) {
  const { t } = useT();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [data, setData] = useState<PurchaseListResult>({ rows: [], total: 0 });
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Purchase | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<PurchaseListResult>('stock:purchaseList', { dateFrom: from, dateTo: to, limit: 200 })
      .then((d) => { setData(d); setError(''); })
      .catch((e: Error) => setError(e.message));
  }, [from, to]);

  useEffect(load, [load]);
  useEffect(() => { api<ShopSettings>('settings:get').then(setShop).catch((e: Error) => setError(e.message)); }, []);

  const view = (id: number) => api<Purchase>('stock:purchaseGet', id).then(setOpen).catch((e: Error) => setError(e.message));

  return (
    <div className="page">
      <button className="btn link back" onClick={onBack}><ArrowLeft size={16} />{t('ord.title')}</button>
      <div className="page-head">
        <div><h1>{t('pur.title')}</h1><p>{t('pur.subtitle')}</p></div>
      </div>
      <div className="toolbar">
        <button className="btn primary" disabled={!shop} onClick={() => setAdding(true)}><Plus size={18} strokeWidth={2.5} />{t('pur.new')}</button>
        <label className="muted">{t('bills.from')}</label>
        <input className="input date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <label className="muted">{t('bills.to')}</label>
        <input className="input date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {error && <div className="error">{error}</div>}
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('col.date')}</th><th>{t('col.invoice')}</th><th>{t('col.supplier')}</th>
              <th className="num">{t('bill.taxable')}</th><th className="num">{t('pur.tax')}</th><th className="num">{t('col.total')}</th><th />
            </tr>
          </thead>
          <tbody>
            {data.rows.map((p) => (
              <tr key={p.id}>
                <td className="muted">{p.invoiceDate}</td>
                <td>{p.invoiceNo ?? '—'}</td>
                <td>{p.supplierName}{p.onKhata && p.paidNowPaise < p.totalPaise && <span className="badge udhaar">{t('pur.onKhata')} {formatINR(p.totalPaise - p.paidNowPaise)}</span>}</td>
                <td className="num">{formatINR(p.taxablePaise)}</td>
                <td className="num">{formatINR(p.cgstPaise + p.sgstPaise + p.igstPaise)}</td>
                <td className="num">{formatINR(p.totalPaise)}</td>
                <td className="num"><button className="btn link" onClick={() => view(p.id)}><Eye size={14} />{t('view')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && !error && <div className="empty">{t('pur.empty')}</div>}
      </div>

      {adding && shop && <PurchaseForm shop={shop} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}

      {open && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setOpen(null)}>
          <div className="modal wide">
            <h2>{open.supplierName} · {open.invoiceNo ?? '—'}</h2>
            <div className="card detail">
              <table>
                <thead><tr><th>{t('col.name')}</th><th className="num">{t('col.qty')}</th><th className="num">{t('col.cost')}</th><th className="num">{t('col.gst')}</th><th className="num">{t('col.total')}</th></tr></thead>
                <tbody>
                  {open.items.map((i, n) => (
                    <tr key={n}><td>{i.name}</td><td className="num">{i.qty} {i.unit}</td><td className="num">{formatINR(i.costPaise)}</td><td className="num">{i.gstRate}%</td><td className="num">{formatINR(i.totalPaise)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-foot"><span className="grand-mini">{formatINR(open.totalPaise)}</span><button className="btn" onClick={() => setOpen(null)}>{t('close')}</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
