import { Fragment, useCallback, useEffect, useState } from 'react';
import { formatINR, formatShopDate, todayIso } from '@bill/shared';
import type { Bill, Customer, CustomerLedger, LedgerEntry, MiniBill, ShopSettings } from '@bill/shared';
import { ChevronDown, ChevronRight, HandCoins, List, ListX, Pencil, Printer, X, Undo2, FileText } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import PaymentForm from './PaymentForm';
import CustomerForm from './CustomerForm';
import PrintPreview from './PrintPreview';
import Receipt from './Receipt';

interface Props {
  customerId: number;
  shop: ShopSettings;
  onClose: () => void;
  /** balance changed: the list behind should reload */
  onChanged: () => void;
}

/** what a khata line says, in the shop's words */
function useDescribe() {
  const { t } = useT();
  return (e: LedgerEntry) =>
    e.kind === 'opening' ? t('udhar.opening')
      : e.kind === 'bill' ? `${t('udhar.billLine')} ${e.ref}`
        : `${t('udhar.paidLine')} (${e.ref.replace(/^(cash|upi|bank|cheque)/, (m) => t(`rmode.${m}` as 'rmode.cash'))})`;
}

/** the lines of a mini bill: items, then discount / GST / round off when there are any, so it adds up to the bill */
function useMiniLines() {
  const { t } = useT();
  return (b: MiniBill) => [
    ...b.items.map((i) => ({ name: i.name, calc: `${i.qty} ${i.unit} × ${formatINR(i.pricePaise)}`, amount: i.amountPaise })),
    ...([['bill.discountGiven', -b.discountPaise], ['udhar.gstAdded', b.taxPaise], ['bill.roundoff', b.roundOffPaise]] as const)
      .filter(([, paise]) => paise !== 0).map(([k, paise]) => ({ name: t(k), calc: '', amount: paise })),
  ];
}

/** A4 statement the shop can print or send as PDF on WhatsApp */
function Statement({ ledger, shop, withItems }: { ledger: CustomerLedger; shop: ShopSettings; withItems: boolean }) {
  const { t } = useT();
  const describe = useDescribe();
  const miniLines = useMiniLines();
  const { customer: c, entries } = ledger;
  const live = entries.filter((e) => !e.cancelled);
  return (
    <div className="statement">
      <div className="st-head">
        <div>
          <div className="st-shop">{shop.shopName}</div>
          {shop.address && <div>{shop.address}</div>}
          {shop.phone && <div>{t('bill.phone')}: {shop.phone}</div>}
        </div>
        <div className="st-title">
          <b>{t('udhar.statement')}</b>
          <div>{formatShopDate(todayIso())}</div>
        </div>
      </div>
      <div className="st-cust">
        <b>{c.name}</b>
        {c.phone && <span> · {c.phone}</span>}
        {c.address && <div>{c.address}</div>}
      </div>
      <table className="st-table">
        <thead>
          <tr><th>{t('col.date')}</th><th className="l">{t('udhar.details')}</th><th>{t('udhar.debit')}</th><th>{t('udhar.credit')}</th><th>{t('udhar.balance')}</th></tr>
        </thead>
        <tbody>
          {live.map((e) => (
            <Fragment key={`${e.kind}${e.id}`}>
              <tr className={withItems && e.bill ? 'st-bill' : ''}>
                <td>{e.date ? formatShopDate(e.date) : ''}</td>
                <td className="l">{describe(e)}</td>
                <td>{e.debitPaise ? formatINR(e.debitPaise) : ''}</td>
                <td>{e.creditPaise ? formatINR(e.creditPaise) : ''}</td>
                <td>{formatINR(e.balancePaise)}</td>
              </tr>
              {/* one table row per item, so a long bill can continue on the next page */}
              {withItems && e.bill && miniLines(e.bill).map((l, n) => (
                <tr key={n} className="st-item">
                  <td />
                  <td className="l"><div className="mini-line"><span>{l.name}</span><span>{l.calc}</span></div></td>
                  <td>{formatINR(l.amount)}</td><td /><td />
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="st-total">
        <span>{c.balancePaise >= 0 ? t('udhar.toPay') : t('udhar.advance')}</span>
        <b>{formatINR(Math.abs(c.balancePaise))}</b>
      </div>
      <div className="st-foot">{t('udhar.stFoot')}</div>
    </div>
  );
}

export default function Khata({ customerId, shop, onClose, onChanged }: Props) {
  const { t } = useT();
  const describe = useDescribe();
  const [ledger, setLedger] = useState<CustomerLedger | null>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState(false);
  const miniLines = useMiniLines();
  /** statement: first ask with or without items (every time), then the preview */
  const [printing, setPrinting] = useState<'ask' | 'plain' | 'items' | null>(null);
  /** bills opened to show their items */
  const [shown, setShown] = useState<ReadonlySet<number>>(new Set());
  const toggle = (id: number) => setShown((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const [bill, setBill] = useState<Bill | null>(null);

  const load = useCallback(() => {
    api<CustomerLedger>('customer:ledger', customerId).then(setLedger).catch((e: Error) => setError(e.message));
  }, [customerId]);
  useEffect(load, [load]);

  const changed = () => { load(); onChanged(); };
  const undo = async (e: LedgerEntry) => {
    if (!confirm(`${t('udhar.confirmUndo')} ${formatINR(e.creditPaise)}?`)) return;
    try { await api<Customer>('customer:cancelPayment', e.id); changed(); } catch (err) { setError((err as Error).message); }
  };

  // Esc closes the top-most layer only
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || paying || editing || bill) return;
      if (printing === 'ask') setPrinting(null);
      else if (!printing) onClose();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [paying, editing, printing, bill, onClose]);

  const c = ledger?.customer;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal wide khata">
        <div className="khata-head">
          <div>
            <h2>{c?.name ?? '…'}</h2>
            {c && <div className="muted">{[c.phone, c.address].filter(Boolean).join(' · ') || '—'}</div>}
          </div>
          {c && (
            <div className="khata-bal">
              <span className="muted">{c.balancePaise >= 0 ? t('udhar.toCollect') : t('udhar.advance')}</span>
              <b className={c.balancePaise > 0 ? 'due-amt' : 'ok-text'}>{formatINR(Math.abs(c.balancePaise))}</b>
              {c.oldestDue && <small className="muted">{t('udhar.since')} {formatShopDate(c.oldestDue)}</small>}
            </div>
          )}
          <button className="btn icon" onClick={onClose} aria-label={t('close')}><X size={18} /></button>
        </div>
        {c && (
          <div className="khata-actions">
            <button className="btn primary" onClick={() => setPaying(true)}><HandCoins size={16} />{t('udhar.payMila')}</button>
            <button className="btn" onClick={() => setPrinting('ask')}><Printer size={16} />{t('udhar.printSt')}</button>
            <button className="btn" onClick={() => setEditing(true)}><Pencil size={16} />{t('cust.edit')}</button>
          </div>
        )}
        {error && <div className="error khata-err">{error}</div>}
        <div className="khata-body">
          <table>
            <thead>
              <tr>
                <th>{t('col.date')}</th><th>{t('udhar.details')}</th><th className="num">{t('udhar.debit')}</th>
                <th className="num">{t('udhar.credit')}</th><th className="num">{t('udhar.balance')}</th><th />
              </tr>
            </thead>
            <tbody>
              {ledger?.entries.map((e) => (
                <Fragment key={`${e.kind}${e.id}`}>
                <tr className={e.cancelled ? 'struck' : ''}>
                  <td className="muted">{e.date ? formatShopDate(e.date) : '—'}</td>
                  <td>
                    {e.bill ? (
                      <button className="btn link bill-toggle" aria-expanded={shown.has(e.id)} onClick={() => toggle(e.id)}>
                        {shown.has(e.id) ? <ChevronDown size={18} /> : <ChevronRight size={18} />}{describe(e)}
                        <small className="muted">{e.bill.items.length} {t('udhar.items')}</small>
                      </button>
                    ) : describe(e)}
                    {e.cancelled && <span className="badge low">{t('bill.cancelled')}</span>}
                  </td>
                  <td className="num">{e.debitPaise ? formatINR(e.debitPaise) : ''}</td>
                  <td className="num ok-text">{e.creditPaise ? formatINR(e.creditPaise) : ''}</td>
                  <td className="num"><b>{formatINR(e.balancePaise)}</b></td>
                  <td className="num">
                    {e.kind === 'bill' && (
                      <button className="btn link" onClick={() => api<Bill>('bill:get', e.id).then(setBill).catch((er: Error) => setError(er.message))}>
                        <FileText size={14} />{t('view')}
                      </button>
                    )}
                    {e.kind === 'payment' && !e.cancelled && (
                      <button className="btn link danger" title={t('udhar.undoHint')} onClick={() => undo(e)}><Undo2 size={14} />{t('udhar.undo')}</button>
                    )}
                  </td>
                </tr>
                {/* amounts sit in the udhaar column, under the bill total they add up to */}
                {e.bill && shown.has(e.id) && miniLines(e.bill).map((l, n) => (
                  <tr key={n} className="mini-bill">
                    <td />
                    <td><div className="mini-line"><span>{l.name}</span><span className="muted">{l.calc}</span></div></td>
                    <td className="num">{formatINR(l.amount)}</td>
                    <td colSpan={3} />
                  </tr>
                ))}
                </Fragment>
              ))}
            </tbody>
          </table>
          {ledger && ledger.entries.length === 0 && <div className="empty">{t('udhar.noEntries')}</div>}
        </div>
      </div>

      {paying && c && <PaymentForm customer={c} onClose={() => setPaying(false)} onSaved={() => { setPaying(false); changed(); }} />}
      {editing && c && <CustomerForm customer={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); changed(); }} />}
      {printing === 'ask' && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && setPrinting(null)}>
          <div className="modal st-ask" role="dialog" aria-label={t('udhar.askItems')}>
            <h2>{t('udhar.askItems')}</h2>
            <div className="st-choices">
              <button className="task" autoFocus onClick={() => setPrinting('plain')}><ListX size={26} /><span><b>{t('udhar.noItems')}</b><small>{t('udhar.noItemsHint')}</small></span></button>
              <button className="task" onClick={() => setPrinting('items')}><List size={26} /><span><b>{t('udhar.withItems')}</b><small>{t('udhar.withItemsHint')}</small></span></button>
            </div>
            <div className="modal-foot"><button className="btn" onClick={() => setPrinting(null)}>{t('cancel')}</button></div>
          </div>
        </div>
      )}
      {(printing === 'plain' || printing === 'items') && ledger && (
        <PrintPreview title={t('udhar.statement')} subtitle={ledger.customer.name} a4 deps={printing}
          notice={(
            <div className="seg">
              <button className={printing === 'plain' ? 'on' : ''} onClick={() => setPrinting('plain')}>{t('udhar.noItems')}</button>
              <button className={printing === 'items' ? 'on' : ''} onClick={() => setPrinting('items')}>{t('udhar.withItems')}</button>
            </div>
          )}
          pdfName={`${ledger.customer.name} statement ${todayIso()}`} phone={ledger.customer.phone} onClose={() => setPrinting(null)}>
          <Statement ledger={ledger} shop={shop} withItems={printing === 'items'} />
        </PrintPreview>
      )}
      {bill && <Receipt bill={bill} shop={shop} onClose={() => setBill(null)} />}
    </div>
  );
}
