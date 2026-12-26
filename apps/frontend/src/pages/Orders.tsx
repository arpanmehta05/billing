import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { OrderItem, OrderList, ShopSettings, Supplier, SupplierListResult } from '@bill/shared';
import { Check, MessageCircle, PackageCheck, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import ItemSearch from '../components/ItemSearch';
import Purchases from './Purchases';

/** "To order": what is finished in the shop. Type it, send the list to a supplier, tick it off when it comes. */
export default function Orders() {
  const { t } = useT();
  const [data, setData] = useState<OrderList | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  /** the row whose goods just came: asks how many */
  const [came, setCame] = useState<{ id: number; qty: string } | null>(null);
  const [sending, setSending] = useState<Supplier[] | null>(null);
  const [bills, setBills] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const call = async (channel: string, payload?: unknown) => {
    try {
      setData(await api<OrderList>(channel, payload)); setError(''); setMsg('');
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };
  useEffect(() => { call('stock:orders'); }, []);

  if (bills) return <Purchases onBack={() => { setBills(false); call('stock:orders'); }} />;

  const items = data?.items ?? [];
  const low = data?.low ?? [];

  const saveQty = (o: OrderItem, v: string) => {
    const qty = Number(v) > 0 ? Number(v) : null;
    if (qty !== o.qty) call('stock:orderQty', { id: o.id, qty });
  };
  const arrived = async (o: OrderItem, qty?: string) => {
    if (o.productId && !(Number(qty) > 0)) return;
    if (!await call('stock:orderArrived', { id: o.id, qty: Number(qty) || null })) return;
    setCame(null);
    setMsg(o.productId ? `${o.name}: +${Number(qty)} ${o.unit} ${t('ord.stockAdded')}` : `${o.name}: ${t('ord.done')}`);
  };
  const addAll = async () => { for (const p of low) if (!await call('stock:orderAdd', { productId: p.productId, qty: p.qty })) return; };

  const openSend = () => api<SupplierListResult>('supplier:list', { sort: 'name', limit: 500 })
    .then((r) => setSending(r.rows.filter((s) => s.phone))).catch((e: Error) => setError(e.message));
  const send = async (phone: string | null) => {
    setSending(null);
    try {
      const shop = await api<ShopSettings>('settings:get');
      const lines = items.map((o, i) => `${i + 1}. ${o.name}${o.qty ? ` - ${o.qty} ${o.unit}`.trimEnd() : ''}`);
      const paste = await api<boolean>('print:openWhatsapp', { phone, text: [t('ord.hello'), '', ...lines, '', shop.shopName].join('\n') });
      setMsg(t(paste ? 'wa.pasteList' : 'wa.enter'));
    } catch (e) {
      setError(`${t('wa.failed')}: ${(e as Error).message}`);
    }
  };
  const onCameKey = (e: KeyboardEvent, o: OrderItem) => {
    if (e.key === 'Enter') { e.preventDefault(); arrived(o, came?.qty); }
    if (e.key === 'Escape') setCame(null);
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>{t('ord.title')}</h1><p>{t('ord.subtitle')}</p></div></div>
      <ItemSearch big inputRef={searchRef} placeholder={t('ord.search')} autoFocus createText={t('ord.addTyped')} createHint={t('ord.addTypedHint')}
        onPick={(p) => call('stock:orderAdd', { productId: p.id })} onCreate={(name) => call('stock:orderAdd', { name })} />
      {error && <div className="error">{error}</div>}
      {msg && <div className="ok-strip"><Check size={18} />{msg}</div>}

      <div className="card orders">
        {items.map((o) => (
          <div key={o.id} className="order">
            <div className="order-name"><b>{o.name}</b>
              {o.currentStock !== null && <small>{t('ord.inShop')}: {o.currentStock} {o.unit}</small>}</div>
            {came?.id === o.id ? (
              <div className="order-came">
                <label htmlFor={`came-${o.id}`}>{t('ord.howMany')}</label>
                <input id={`came-${o.id}`} className="input" type="number" min="0" step="any" autoFocus value={came.qty}
                  onFocus={(e) => e.target.select()} onChange={(e) => setCame({ id: o.id, qty: e.target.value })} onKeyDown={(e) => onCameKey(e, o)} />
                <button className="btn primary" disabled={!(Number(came.qty) > 0)} onClick={() => arrived(o, came.qty)}><Check size={16} />{t('ord.addStock')}</button>
                <button className="btn" onClick={() => setCame(null)}>{t('cancel')}</button>
              </div>
            ) : (
              <>
                <label className="order-qty">
                  <input key={o.qty ?? ''} className="input" type="number" min="0" step="any" defaultValue={o.qty ?? ''} placeholder={t('ord.qty')} aria-label={`${o.name}: ${t('ord.qty')}`}
                    onBlur={(e) => saveQty(o, e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); searchRef.current?.focus(); } }} />
                  <span className="muted">{o.unit}</span>
                </label>
                <button className="btn" onClick={() => (o.productId ? setCame({ id: o.id, qty: String(o.qty ?? '') }) : arrived(o))}><PackageCheck size={18} />{t('ord.came')}</button>
                <button className="btn link danger" aria-label={`${t('delete')}: ${o.name}`} title={t('delete')} onClick={() => call('stock:orderRemove', o.id)}><Trash2 size={16} /></button>
              </>
            )}
          </div>
        ))}
        {data && items.length === 0 && <div className="empty">{t('ord.empty')}</div>}
        {items.length > 0 && (
          <div className="order-foot">
            {sending ? (
              <div className="send-to">
                <b>{t('ord.sendTo')}</b>
                {sending.map((s) => <button key={s.id} className="btn" onClick={() => send(s.phone)}>{s.name}</button>)}
                <button className="btn" onClick={() => send(null)}>{t('ord.other')}</button>
                <button className="btn link" onClick={() => setSending(null)}>{t('cancel')}</button>
              </div>
            ) : (
              <button className="btn wa" onClick={openSend}><MessageCircle size={18} />{t('ord.send')}</button>
            )}
          </div>
        )}
      </div>

      {low.length > 0 && (
        <section className="low-list">
          <header><h3>{t('ord.low')}</h3><button className="btn link" onClick={addAll}><Plus size={16} />{t('ord.addAll')}</button></header>
          <div className="chips">
            {low.map((p) => (
              <button key={p.productId} className="chip" onClick={() => call('stock:orderAdd', { productId: p.productId, qty: p.qty })}>
                <Plus size={16} />{p.name} <small className="bad-text">{p.currentStock} {p.unit}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      <button className="btn link more-bills" onClick={() => setBills(true)}><ReceiptText size={16} />{t('ord.bills')}</button>
    </div>
  );
}
