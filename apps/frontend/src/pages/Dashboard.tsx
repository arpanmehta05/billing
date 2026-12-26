import { useCallback, useEffect, useState } from 'react';
import { formatINR, formatShopDate, itemLabel, todayIso } from '@bill/shared';
import type { Bill, Dashboard as Data, ShopSettings } from '@bill/shared';
import { AlertTriangle, ArrowRight, Banknote, CalendarClock, HandCoins, Package, ReceiptText, RefreshCw, Smartphone, Truck } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import Receipt from '../components/Receipt';
import PurchaseForm from '../components/PurchaseForm';

type Go = (page: 'billing' | 'bills' | 'udhaar' | 'items' | 'purchases' | 'suppliers', filter?: 'expiring') => void;

/** Home screen: today's money at a glance, then what needs attention (udhaar, low stock, expiry) */
export default function Dashboard({ go }: { go: Go }) {
  const { t } = useT();
  const [d, setD] = useState<Data | null>(null);
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<Data>('report:dashboard').then((x) => { setD(x); setError(''); }).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    api<ShopSettings>('settings:get').then(setShop).catch(() => {});
    // come back to the app after a while: fresh numbers
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  if (!d) return <div className="page">{error ? <div className="error">{error}</div> : <div className="empty">…</div>}</div>;
  // cash paid to suppliers today (already taken out of the drawer figure)
  const cashOut = d.today.byMode.cash + d.today.receivedByMode.cash - d.today.cashInHandPaise;

  const max = Math.max(...d.last7.map((x) => x.salesPaise), 1);
  const day = (iso: string) => iso === todayIso() ? t('dash.today') : new Date(`${iso}T00:00`).toLocaleDateString('en-IN', { weekday: 'short' });

  return (
    <div className="page dash">
      <div className="page-head">
        <div>
          <h1>{t('dash.title')}</h1>
          <p>{formatShopDate(todayIso())} · {d.today.bills} {t('dash.billsToday')}
            <button className="btn link" onClick={load}><RefreshCw size={14} />{t('dash.refresh')}</button></p>
        </div>
      </div>
      {error && <div className="error">{error}</div>}

      <div className="tasks">
        <button className="task lead" onClick={() => go('billing')}><ReceiptText size={26} /><span><b>{t('dash.newBill')}</b><small>{t('dash.newBillHint')}</small></span></button>
        <button className="task" onClick={() => go('udhaar')}><HandCoins size={26} /><span><b>{t('dash.gotMoney')}</b><small>{t('dash.gotMoneyHint')}</small></span></button>
        <button className="task" onClick={() => go('purchases')}><Truck size={26} /><span><b>{t('dash.gotStock')}</b><small>{t('dash.gotStockHint')}</small></span></button>
      </div>

      <div className="kpis">
        <div className="kpi main">
          <span>{t('dash.salesToday')}</span>
          <b>{formatINR(d.today.salesPaise)}</b>
          <small>{t('dash.thisMonth')}: {formatINR(d.month.salesPaise)}</small>
        </div>
        <div className="kpi">
          <span><Banknote size={15} />{t('dash.cashInHand')}</span>
          <b>{formatINR(d.today.cashInHandPaise)}</b>
          <small>{d.today.receivedByMode.cash ? `${t('dash.incl')} ${formatINR(d.today.receivedByMode.cash)} ${t('dash.udhaarBack')}` : t('dash.cashSales')}
            {cashOut > 0 && <> · {t('dash.cashToSup')} {formatINR(cashOut)}</>}</small>
        </div>
        <div className="kpi">
          <span><Smartphone size={15} />UPI</span>
          <b>{formatINR(d.today.byMode.upi + d.today.receivedByMode.upi)}</b>
          <small>{d.today.byMode.card ? `${t('pay.card')} ${formatINR(d.today.byMode.card)}` : t('dash.upiSales')}</small>
        </div>
        <div className="kpi warn">
          <span><HandCoins size={15} />{t('dash.udhaarGiven')}</span>
          <b>{formatINR(d.today.byMode.credit)}</b>
          <small>{t('dash.udhaarBackToday')}: {formatINR(d.today.receivedPaise)}</small>
        </div>
      </div>

      <div className="dash-grid">
        <section className="card dash-card">
          <header><h3>{t('dash.last7')}</h3><span className="muted">{formatINR(d.last7.reduce((s, x) => s + x.salesPaise, 0))}</span></header>
          <div className="bars" role="img" aria-label={t('dash.last7')}>
            {d.last7.map((x) => (
              <div key={x.date} className={`bar${x.date === todayIso() ? ' today' : ''}`} title={`${formatShopDate(x.date)}: ${formatINR(x.salesPaise)} · ${x.bills} ${t('dash.bills')}`}>
                <em>{x.salesPaise ? formatINR(x.salesPaise).replace(/\.00$/, '') : ''}</em>
                <i style={{ height: `${Math.max((x.salesPaise / max) * 100, x.salesPaise ? 3 : 0)}%` }} />
                <span>{day(x.date)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card dash-card">
          <header>
            <h3>{t('dash.udhaarOut')}</h3>
            <button className="btn link" onClick={() => go('udhaar')}>{t('dash.seeAll')}<ArrowRight size={14} /></button>
          </header>
          <div className="dash-big warn-text">{formatINR(d.udhaar.totalDuePaise)} <small className="muted">· {d.udhaar.dueCount} {t('udhar.people')}</small></div>
          <ul className="dash-list">
            {d.udhaar.top.map((c) => (
              <li key={c.id}>
                <span>{c.name}{c.oldestDue && <small className="muted"> · {t('udhar.since')} {formatShopDate(c.oldestDue)}</small>}</span>
                <b className="warn-text">{formatINR(c.balancePaise)}</b>
              </li>
            ))}
            {d.udhaar.top.length === 0 && <li className="muted">{t('udhar.noneDue')}</li>}
          </ul>
          <button className="dash-payable" onClick={() => go('suppliers')}>
            <span>{t('dash.payable')}{d.payable.dueCount > 0 && <small className="muted"> · {d.payable.dueCount} {t('sup.suppliers')}</small>}</span>
            <b>{formatINR(d.payable.totalDuePaise)}</b><ArrowRight size={14} />
          </button>
        </section>

        <section className="card dash-card">
          <header>
            <h3>{t('dash.lowStock')} <span className={`badge${d.lowStock.count ? ' low' : ''}`}>{d.lowStock.count}</span></h3>
            <button className="btn link" onClick={() => go('items')}>{t('dash.seeAll')}<ArrowRight size={14} /></button>
          </header>
          <ul className="dash-list">
            {d.lowStock.rows.slice(0, 8).map((p) => (
              <li key={p.id}>
                <span>{itemLabel(p)}</span>
                <span className={p.currentStock <= 0 ? 'bad-text' : 'warn-text'}>{p.currentStock} {p.unit} <small className="muted">/ {t('dash.min')} {p.minStockAlert}</small></span>
              </li>
            ))}
            {d.lowStock.rows.length === 0 && <li className="muted">{t('dash.stockOk')}</li>}
          </ul>
          {d.lowStock.rows.length > 0 && shop && (
            <button className="btn dash-order" onClick={() => setOrdering(true)}><Truck size={16} />{t('dash.orderThese')}</button>
          )}
        </section>

        <section className="card dash-card">
          <header><h3>{t('dash.stock')}</h3></header>
          <div className="dash-big"><Package size={20} /> {formatINR(d.stockValuePaise)}</div>
          <div className="muted dash-note">{t('dash.stockValueHint')}</div>
          {d.expiringCount > 0 && (
            <button className="dash-alert" onClick={() => go('items', 'expiring')}>
              <CalendarClock size={16} /> {d.expiringCount} {t('dash.expiring')} <ArrowRight size={14} />
            </button>
          )}
        </section>
      </div>

      <section className="card">
        <header className="dash-head"><h3>{t('dash.recent')}</h3><button className="btn link" onClick={() => go('bills')}>{t('dash.seeAll')}<ArrowRight size={14} /></button></header>
        <table>
          <tbody>
            {d.recentBills.map((b) => (
              <tr key={b.id} className={`clickable${b.status === 'cancelled' ? ' struck' : ''}`}
                onClick={() => api<Bill>('bill:get', b.id).then(setBill).catch((e: Error) => setError(e.message))}>
                <td><b>{b.billNo}</b></td>
                <td className="muted">{b.billDate === todayIso() ? t('dash.today') : formatShopDate(b.billDate)}</td>
                <td>{b.customerName ?? <span className="muted">{t('dash.walkIn')}</span>}</td>
                <td>{b.paymentMode === 'credit' ? <span className="badge udhaar">{t('pay.credit')}</span> : <span className="muted">{t(`pay.${b.paymentMode}`)}</span>}</td>
                <td className="num"><b>{formatINR(b.totalPaise)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        {d.recentBills.length === 0 && <div className="empty"><AlertTriangle size={16} /> {t('dash.noBills')}</div>}
      </section>

      {bill && shop && <Receipt bill={bill} shop={shop} onClose={() => setBill(null)} />}
      {ordering && shop && (
        <PurchaseForm shop={shop} initial={d.lowStock.rows} onClose={() => setOrdering(false)} onSaved={() => { setOrdering(false); load(); }} />
      )}
    </div>
  );
}
