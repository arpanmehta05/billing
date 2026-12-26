import { useCallback, useEffect, useState } from 'react';
import { daysLeft, formatINR, formatShopDate } from '@bill/shared';
import type { Customer, CustomerListResult, ShopSettings } from '@bill/shared';
import { BookOpen, HandCoins, UserPlus } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import Khata from '../components/Khata';
import PaymentForm from '../components/PaymentForm';
import CustomerForm from '../components/CustomerForm';

type Sort = 'balance' | 'oldest' | 'name';

/** Udhaar tab: who owes how much, since when; open a khata; record "payment mila" */
export default function Udhaar() {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const [dueOnly, setDueOnly] = useState(true);
  const [sort, setSort] = useState<Sort>('balance');
  const [data, setData] = useState<CustomerListResult>({ rows: [], totalDuePaise: 0, dueCount: 0 });
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [paying, setPaying] = useState<Customer | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<CustomerListResult>('customer:list', { search, dueOnly, sort, limit: 500 })
      .then((d) => { setData(d); setError(''); })
      .catch((e: Error) => setError(e.message));
  }, [search, dueOnly, sort]);
  useEffect(() => { const h = setTimeout(load, 150); return () => clearTimeout(h); }, [load]);
  useEffect(() => { api<ShopSettings>('settings:get').then(setShop).catch(() => {}); }, []);

  const ago = (d: string) => {
    const n = -daysLeft(d);
    return n <= 0 ? t('udhar.today') : t('udhar.daysAgo').replace('{n}', String(n));
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('udhar.title')}</h1>
          <p>{t('udhar.subtitle')}</p>
        </div>
        <div className="head-actions">
          <div className="due-total">
            <span>{t('udhar.totalDue')} · {data.dueCount} {t('udhar.people')}</span>
            <b>{formatINR(data.totalDuePaise)}</b>
          </div>
        </div>
      </div>

      <div className="toolbar">
        <button className="btn primary" onClick={() => setAdding(true)}><UserPlus size={18} />{t('cust.add')}</button>
        <input className="input" placeholder={t('udhar.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="seg">
          {(['balance', 'oldest', 'name'] as const).map((s) => (
            <button key={s} className={sort === s ? 'on' : ''} onClick={() => setSort(s)}>{t(`udhar.sort.${s}` as const)}</button>
          ))}
        </div>
        <button className={`chip${dueOnly ? ' on' : ''}`} onClick={() => setDueOnly(!dueOnly)}>{t('udhar.dueOnly')}</button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('bill.customer')}</th><th className="num">{t('udhar.balance')}</th><th>{t('udhar.oldest')}</th>
              <th>{t('udhar.lastPay')}</th><th>{t('udhar.lastBill')}</th><th className="num">{t('col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((c) => (
              <tr key={c.id} className="clickable" onClick={() => setOpen(c.id)}>
                <td>{c.name}<div className="hint">{c.phone ?? '—'}</div></td>
                <td className="num">
                  <b className={c.balancePaise > 0 ? 'due-amt' : c.balancePaise < 0 ? 'ok-text' : 'muted'}>{formatINR(Math.abs(c.balancePaise))}</b>
                  {c.balancePaise < 0 && <div className="hint ok-text">{t('udhar.advance')}</div>}
                </td>
                <td>{c.oldestDue ? <>{formatShopDate(c.oldestDue)}<div className={`hint${-daysLeft(c.oldestDue) > 60 ? ' bad' : ''}`}>{ago(c.oldestDue)}</div></> : <span className="muted">—</span>}</td>
                <td className="muted">{c.lastPaymentOn ? formatShopDate(c.lastPaymentOn) : '—'}</td>
                <td className="muted">{c.lastBillOn ? formatShopDate(c.lastBillOn) : '—'}</td>
                <td className="num nowrap" onClick={(e) => e.stopPropagation()}>
                  {c.balancePaise > 0 && <button className="btn link" onClick={() => setPaying(c)}><HandCoins size={14} />{t('udhar.payMila')}</button>}
                  <button className="btn link" onClick={() => setOpen(c.id)}><BookOpen size={14} />{t('udhar.khata')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && !error && <div className="empty">{dueOnly && !search ? t('udhar.noneDue') : t('udhar.noMatch')}</div>}
      </div>

      {open !== null && shop && <Khata customerId={open} shop={shop} onClose={() => setOpen(null)} onChanged={load} />}
      {paying && <PaymentForm customer={paying} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); load(); }} />}
      {adding && <CustomerForm onClose={() => setAdding(false)} onSaved={(c) => { setAdding(false); load(); setOpen(c.id); }} />}
    </div>
  );
}
