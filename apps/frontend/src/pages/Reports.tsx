import { useEffect, useState } from 'react';
import { formatINR } from '@bill/shared';
import type { GstSection, GstSummary, StockValuation } from '@bill/shared';
import { api } from '../api/client';
import { Download } from 'lucide-react';
import { useT, type Key } from '../i18n';

type Tab = 'gst' | 'stock' | 'registers';
const TABS: { id: Tab; label: Key }[] = [
  { id: 'gst', label: 'rep.tab.gst' },
  { id: 'stock', label: 'rep.tab.stock' },
  { id: 'registers', label: 'rep.tab.registers' },
];
const today = () => new Date().toLocaleDateString('sv-SE');

function saveText(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function Table({ title, s }: { title: string; s: GstSection }) {
  const { t } = useT();
  return (
    <div className="card rep-block">
      <div className="rep-title">{title} <span className="muted">· {s.docCount} {t('rep.docs')}</span></div>
      <table>
        <thead>
          <tr><th>{t('col.gst')}</th><th className="num">{t('rep.taxable')}</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th></tr>
        </thead>
        <tbody>
          {s.rows.map((r) => (
            <tr key={r.gstRate}>
              <td>{r.gstRate}%</td><td className="num">{formatINR(r.taxablePaise)}</td><td className="num">{formatINR(r.cgstPaise)}</td>
              <td className="num">{formatINR(r.sgstPaise)}</td><td className="num">{formatINR(r.igstPaise)}</td>
            </tr>
          ))}
          <tr className="rep-total">
            <td>{t('bill.total')}</td><td className="num">{formatINR(s.totals.taxablePaise)}</td><td className="num">{formatINR(s.totals.cgstPaise)}</td>
            <td className="num">{formatINR(s.totals.sgstPaise)}</td><td className="num">{formatINR(s.totals.igstPaise)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default function Reports() {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>('gst');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [gst, setGst] = useState<GstSummary | null>(null);
  const [stock, setStock] = useState<StockValuation | null>(null);
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const [error, setError] = useState('');

  useEffect(() => {
    if (tab === 'gst' && month) api<GstSummary>('report:gstSummary', month).then((d) => { setGst(d); setError(''); }).catch((e: Error) => setError(e.message));
    if (tab === 'stock') api<StockValuation>('report:stockValuation').then((d) => { setStock(d); setError(''); }).catch((e: Error) => setError(e.message));
  }, [tab, month]);

  const download = (channel: string, file: string) =>
    api<string>(channel, { dateFrom: from, dateTo: to }).then((csv) => saveText(file, csv)).catch((e: Error) => setError(e.message));

  const net = gst?.net;

  return (
    <div className="page">
      <div className="page-head"><div><h1>{t('rep.title')}</h1><p>{t('rep.subtitle')}</p></div></div>
      <div className="toolbar">
        {TABS.map((x) => (
          <button key={x.id} className={`chip${tab === x.id ? ' on' : ''}`} onClick={() => setTab(x.id)}>{t(x.label)}</button>
        ))}
      </div>
      {error && <div className="error">{error}</div>}

      {tab === 'gst' && (
        <>
          <div className="toolbar">
            <label className="muted">{t('rep.month')}</label>
            <input className="input date" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </div>
          {gst && net && (
            <>
              <Table title={t('rep.sales')} s={gst.sales} />
              <Table title={t('rep.purchases')} s={gst.purchases} />
              <div className="card rep-net">
                <div>
                  <div className="rep-title">{t('rep.net')}</div>
                  <div className="muted">CGST {formatINR(net.cgstPaise)} · SGST {formatINR(net.sgstPaise)} · IGST {formatINR(net.igstPaise)}</div>
                </div>
                <div className="rep-net-amt">
                  <div className="grand-mini">{formatINR(Math.abs(net.totalPaise))}</div>
                  <div className={`badge${net.totalPaise > 0 ? ' low' : ''}`}>{net.totalPaise > 0 ? t('rep.payable') : t('rep.credit')}</div>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {tab === 'stock' && stock && (
        <>
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>{t('col.name')}</th><th className="num">{t('col.stock')}</th><th className="num">{t('col.cost')}</th>
                  <th className="num">{t('rep.costValue')}</th><th className="num">{t('col.price')}</th><th className="num">{t('rep.saleValue')}</th>
                </tr>
              </thead>
              <tbody>
                {stock.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td><td className="num">{r.stock} {r.unit}</td><td className="num">{formatINR(r.costPaise)}</td>
                    <td className="num">{formatINR(r.valuePaise)}</td><td className="num">{formatINR(r.salePricePaise)}</td><td className="num">{formatINR(r.saleValuePaise)}</td>
                  </tr>
                ))}
                <tr className="rep-total">
                  <td colSpan={3}>{t('bill.total')}</td><td className="num">{formatINR(stock.totalCostValuePaise)}</td>
                  <td /><td className="num">{formatINR(stock.totalSaleValuePaise)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'registers' && (
        <div className="card rep-block pad">
          <div className="toolbar">
            <label className="muted">{t('bills.from')}</label>
            <input className="input date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <label className="muted">{t('bills.to')}</label>
            <input className="input date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="chips">
            <button className="btn primary" onClick={() => download('report:salesRegisterCsv', `sales-register_${from}_${to}.csv`)}><Download size={16} />{t('rep.salesCsv')}</button>
            <button className="btn" onClick={() => download('report:purchaseRegisterCsv', `purchase-register_${from}_${to}.csv`)}><Download size={16} />{t('rep.purchaseCsv')}</button>
          </div>
          <p className="muted">{t('rep.registersHint')}</p>
        </div>
      )}
    </div>
  );
}
