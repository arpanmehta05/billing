import { useEffect, useRef, useState } from 'react';
import { effectiveScheme, todayIso, expiryState, itemLabel, normalizeMobile, toPaise, fromPaise, GST_STATES, BILL_PAYMENT_MODES, calcBill, formatINR, isInterstate, isPct, lineDiscountPaise } from '@bill/shared';
import type { CreateBillResult, Customer, PaymentMode, Product, ShopSettings } from '@bill/shared';
import { api } from '../api/client';
import { Trash2, Save, FilePlus2, ChevronDown, ChevronUp, BadgePercent, TriangleAlert, Minus, Plus, Banknote, Smartphone, CreditCard, NotebookPen } from 'lucide-react';
import { useT } from '../i18n';
import Receipt from '../components/Receipt';
import ItemSearch from '../components/ItemSearch';
import QuickItem from '../components/QuickItem';
import ExpiryTag from '../components/ExpiryTag';
import CustomerFields from '../components/CustomerFields';

interface Line {
  productId: number;
  name: string;
  unit: string;
  pricePaise: number;
  /** rate box text in rupees: editable for special rates (plumbers, contractors) */
  rate: string;
  /** the item's normal rate, to show when a special rate is used */
  listPaise: number;
  gstRate: number;
  qty: number;
  /** line discount % (0-100) */
  disc: number;
  expiryDate: string | null;
  /** added as a new item on this bill without a stock count: going below zero is expected, no warning */
  uncounted?: boolean;
}

const PAY_ICON = { cash: Banknote, upi: Smartphone, card: CreditCard, credit: NotebookPen } as const;

/** '' or junk -> 0, clamps to 0-100 */
const pct = (v: string) => { const n = Number(v); return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0; };

export default function Billing() {
  const { t } = useT();
  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [cart, setCart] = useState<Line[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [picked, setPicked] = useState<Customer | null>(null);
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [state, setState] = useState('');
  const [pay, setPay] = useState<PaymentMode>('cash');
  const [billDisc, setBillDisc] = useState('');
  const [showGst, setShowGst] = useState(false);
  /** discount boxes stay out of the way until asked for */
  const [showDisc, setShowDisc] = useState(false);
  /** typed text of an item that isn't in Items yet: the quick "new item" boxes are open */
  const [newItem, setNewItem] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState<CreateBillResult | null>(null);
  const input = useRef<HTMLInputElement>(null);
  /** qty box of each cart line, so adding an item jumps straight to its quantity */
  const qtyRefs = useRef(new Map<number, HTMLInputElement>());
  /** line whose qty box gets focus once React has drawn it (a timer can fire before the new row exists) */
  const [focusLine, setFocusLine] = useState<{ id: number } | null>(null);
  const focusQty = (productId: number) => setFocusLine({ id: productId });
  useEffect(() => {
    if (!focusLine) return;
    const el = qtyRefs.current.get(focusLine.id);
    if (!el) return; // row not drawn yet: try again on the next render
    el.focus(); el.select();
    setFocusLine(null); // once only, or typing in the cart would keep re-selecting this box
  }, [focusLine, cart]);

  useEffect(() => { api<ShopSettings>('settings:get').then(setShop).catch((e: Error) => setError(e.message)); }, []);

  const add = (p: Product, qty = 1, uncounted = false) => {
    setCart((c) => {
      const i = c.findIndex((l) => l.productId === p.id);
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qty: l.qty + qty } : l));
      return [...c, { productId: p.id, name: itemLabel(p), unit: p.unit, pricePaise: p.salePricePaise, rate: fromPaise(p.salePricePaise), listPaise: p.salePricePaise, gstRate: p.gstRate, qty, disc: 0, expiryDate: p.expiryDate, uncounted }];
    });
    setError('');
  };
  const focusSearch = () => setTimeout(() => input.current?.focus(), 0);
  const setQty = (i: number, qty: number) => setCart(cart.map((x, j) => (j === i ? { ...x, qty } : x)));

  // before the "GST from" date bills are still made without GST
  const scheme = shop ? effectiveScheme(shop, todayIso()) : 'unregistered';
  const applyTax = scheme === 'regular';
  const igst = applyTax && isInterstate(shop?.gstin, gstin);
  const billPct = pct(billDisc);
  // same discount maths as the server (shared lineDiscountPaise), so the screen total = saved total
  const priced = cart.map((l) => ({ ...l, discountPaise: lineDiscountPaise(l.qty, l.pricePaise, l.disc, billPct) }));
  const discountTotal = priced.reduce((s, l) => s + l.discountPaise, 0);
  const totals = shop ? calcBill(priced, { inclusive: shop.priceInclusive, applyTax, interstate: igst }) : null;

  const onGstin = (v: string) => {
    setGstin(v);
    const st = GST_STATES[v.slice(0, 2)];
    if (v.length === 15 && st) setState(st);
  };
  // a warning only: the shop may still sell it (e.g. sealed putty a week past the date) at its own judgement
  const expired = cart.filter((l) => expiryState(l.expiryDate) === 'expired');
  const full = shop?.customerMode === 'full';
  const phoneBad = phone.trim() !== '' && !normalizeMobile(phone);
  const missing = [shop?.requireName && !name.trim() && t('bill.customer'), shop?.requirePhone && !phone.trim() && t('bill.phone')].filter(Boolean);
  const rateOk = (r: string) => r.trim() !== '' && Number.isFinite(Number(r)) && Number(r) >= 0;
  const udhaarNeeds = pay === 'credit' && !picked && (!name.trim() || !normalizeMobile(phone));
  const canSave = newItem === null && !udhaarNeeds && cart.length > 0 && cart.every((l) => l.qty > 0 && isPct(l.disc) && rateOk(l.rate)) && !phoneBad && missing.length === 0;

  const [saving, setSaving] = useState(false);
  const save = async () => {
    // done = bill already saved and its preview is open: Ctrl+Enter must not save the same cart twice
    if (!canSave || saving || done) return;
    setSaving(true);
    try {
      const r = await api<CreateBillResult>('bill:create', {
        items: cart.map((l) => ({ productId: l.productId, qty: l.qty, discountPct: l.disc, ...(l.pricePaise !== l.listPaise && { pricePaise: l.pricePaise }) })),
        billDiscountPct: billPct,
        customerName: name, customerPhone: phone, customerAddress: address, customerGstin: gstin,
        customerState: state, paymentMode: pay, customerId: picked?.id ?? null,
      });
      setDone(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setCart([]); setName(''); setPhone(''); setPicked(null); setAddress(''); setGstin(''); setState(''); setPay('cash'); setBillDisc(''); setShowGst(false); setShowDisc(false); setNewItem(null); setDone(null); setError('');
    focusSearch();
  };

  // re-bound every render so save() always sees the current cart
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.ctrlKey && e.key === 'Enter') save(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const negative = (done?.negativeStock ?? []).filter((n) => !cart.some((l) => l.uncounted && l.name === n));

  return (
    <div className="page">
      <div className="page-head"><h1>{t('bill.title')}</h1></div>
      {error && <div className="error">{error}</div>}

      <div className="bill-grid">
        <section>
          <ItemSearch big popular autoFocus inputRef={input} placeholder={t('bill.scan')}
            onPick={(p) => { setNewItem(null); add(p); focusQty(p.id); }} onCreate={setNewItem} />
          {newItem !== null && (
            <QuickItem key={newItem} typed={newItem} askGst={applyTax}
              onClose={() => { setNewItem(null); focusSearch(); }}
              onAdded={(p, qty, stockKnown) => { setNewItem(null); add(p, qty, !stockKnown); focusSearch(); }} />
          )}

          {(cart.length > 0 || newItem === null) && <div className="card">
            {cart.length > 0 && <table className={`cart${showDisc ? ' with-disc' : ''}`}>
              <thead>
                <tr>
                  <th>{t('col.name')}</th><th className="num">{t('col.rate')}</th>
                  <th className="num">{t('col.qty')}</th>{showDisc && <th className="num">{t('col.disc')}</th>}
                  <th className="num">{t('col.amount')}</th><th />
                </tr>
              </thead>
              <tbody>
                {cart.map((l, i) => (
                  <tr key={l.productId}>
                    <td>{l.name}<div className="muted hint">{applyTax && `${l.gstRate}% GST · `}{l.unit} <ExpiryTag date={l.expiryDate} /></div></td>
                    <td className="num">
                      <input className="input qty rate" type="number" min="0" step="0.01" value={l.rate} aria-label={t('col.rate')}
                        aria-invalid={!rateOk(l.rate)}
                        onChange={(e) => setCart(cart.map((x, j) => (j === i ? { ...x, rate: e.target.value, pricePaise: rateOk(e.target.value) ? toPaise(e.target.value) : x.pricePaise } : x)))} />
                      {l.pricePaise !== l.listPaise && <div className="hint">{t('bill.listRate')} {formatINR(l.listPaise)}</div>}
                    </td>
                    <td className="num">
                      <div className="stepper">
                      <button type="button" aria-label={t('bill.less')} disabled={l.qty <= 1} onClick={() => setQty(i, l.qty - 1)}><Minus size={16} /></button>
                      <input className="input qty" type="number" min="0" step="any" value={l.qty} aria-label={t('col.qty')}
                        ref={(el) => { if (el) qtyRefs.current.set(l.productId, el); else qtyRefs.current.delete(l.productId); }}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey) { e.preventDefault(); input.current?.focus(); } }}
                        onChange={(e) => setQty(i, Number(e.target.value))} />
                      <button type="button" aria-label={t('bill.more')} onClick={() => setQty(i, l.qty + 1)}><Plus size={16} /></button>
                      </div>
                    </td>
                    {showDisc && <td className="num">
                      <input className="input qty disc" type="number" min="0" max="100" step="any" value={l.disc || ''} placeholder="0"
                        aria-label={t('col.disc')}
                        onChange={(e) => setCart(cart.map((x, j) => (j === i ? { ...x, disc: pct(e.target.value) } : x)))} />
                    </td>}
                    <td className="num">
                      {totals ? formatINR(totals.lines[i].totalPaise) : ''}
                      {priced[i].discountPaise > 0 && <div className="hint ok-text">-{formatINR(priced[i].discountPaise)}</div>}
                    </td>
                    <td className="num">
                      <button className="btn link danger" aria-label={t('delete')}
                        onClick={() => { setCart(cart.filter((_, j) => j !== i)); input.current?.focus(); }}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>}
            {cart.length === 0 && (
              <ol className="steps">
                <li>{t('bill.step1')}</li>
                <li>{t('bill.step2')}</li>
                <li>{t('bill.step3')}</li>
              </ol>
            )}
          </div>}
        </section>

        <aside className="summary card">
          <CustomerFields name={name} phone={phone} setName={setName} setPhone={setPhone} picked={picked} phoneBad={phoneBad}
            requireName={shop?.requireName || pay === 'credit'} requirePhone={shop?.requirePhone || pay === 'credit'}
            onPick={(c) => {
              setPicked(c);
              if (!c) return;
              setName(c.name); setPhone(c.phone ?? '');
              if (c.address) setAddress(c.address);
              if (c.gstin) { setGstin(c.gstin); setShowGst(true); }
              if (c.state) setState(c.state);
            }} />
          {!full && (
            <button type="button" className="btn link more" onClick={() => setShowGst(!showGst)} aria-expanded={showGst}>
              {showGst ? <ChevronUp size={15} /> : <ChevronDown size={15} />}{t('bill.gstDetails')}
              {!showGst && (address || gstin) && <span className="dot-mini" />}
            </button>
          )}
          {(full || showGst) && (
            <>
              <div className="field">
                <label>{t('bill.address')}</label>
                <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="two">
                <div className="field">
                  <label>{t('bill.gstin')}</label>
                  <input className="input" value={gstin} onChange={(e) => onGstin(e.target.value.toUpperCase())} maxLength={15} />
                </div>
                <div className="field">
                  <label>{t('bill.state')}</label>
                  <input className="input" value={state} onChange={(e) => setState(e.target.value)} />
                </div>
              </div>
            </>
          )}
          <div className="field">
            <label>{t('bill.payment')}</label>
            <div className="pay-modes">
              {BILL_PAYMENT_MODES.map((m) => {
                const Icon = PAY_ICON[m];
                return <button key={m} type="button" aria-pressed={pay === m} className={pay === m ? 'on' : ''} onClick={() => setPay(m)}><Icon size={18} />{t(`pay.${m}`)}</button>;
              })}
            </div>
          </div>
          {!showDisc && (
            <button type="button" className="btn link more" onClick={() => setShowDisc(true)}><BadgePercent size={16} />{t('bill.giveDiscount')}</button>
          )}
          {showDisc && <div className="field disc-row">
            <label htmlFor="bill-disc"><BadgePercent size={15} />{t('bill.discount')}</label>
            <div className="disc-input">
              <input id="bill-disc" className="input" type="number" min="0" max="100" step="any" placeholder="0"
                value={billDisc} onChange={(e) => setBillDisc(e.target.value)} />
              <span>%</span>
            </div>
          </div>}
          <hr />
          {discountTotal > 0 && (
            <div className="r-row ok-text"><span>{t('bill.discountGiven')}</span><span>-{formatINR(discountTotal)}</span></div>
          )}
          {totals && applyTax && (
            <>
              <div className="r-row"><span className="muted">{t('bill.taxable')}</span><span>{formatINR(totals.taxablePaise)}</span></div>
              {igst ? (
                <div className="r-row"><span className="muted">IGST</span><span>{formatINR(totals.igstPaise)}</span></div>
              ) : (
                <>
                  <div className="r-row"><span className="muted">{t('bill.cgst')}</span><span>{formatINR(totals.cgstPaise)}</span></div>
                  <div className="r-row"><span className="muted">{t('bill.sgst')}</span><span>{formatINR(totals.sgstPaise)}</span></div>
                </>
              )}
            </>
          )}
          {totals && totals.roundOffPaise !== 0 && (
            <div className="r-row"><span className="muted">{t('bill.roundoff')}</span><span>{formatINR(totals.roundOffPaise)}</span></div>
          )}
          <div className="grand">
            <span>{t('bill.total')}</span>
            <span>{formatINR(totals?.grandTotalPaise ?? 0)}</span>
          </div>
          {expired.length > 0 && (
            <div className="exp-warn"><TriangleAlert size={15} />{t('exp.billWarn')}: {expired.map((l) => l.name).join(', ')}</div>
          )}
          {cart.length > 0 && missing.length > 0 && <div className="hint bad">{t('bill.needed')}: {missing.join(', ')}</div>}
          {cart.length > 0 && udhaarNeeds && <div className="hint bad">{t('udhar.needs')}</div>}
          {newItem !== null && <div className="hint">{t('quick.finish')}</div>}
          <button className="btn cta big" disabled={!canSave || saving} onClick={save} title="Ctrl+Enter"><Save size={20} />{t('bill.save')}</button>
        </aside>
      </div>

      {done && shop && (
        <Receipt
          bill={done}
          shop={shop}
          onClose={reset}
          notice={negative.length > 0 && <span className="bad">{t('bill.negWarn')} {negative.join(', ')}</span>}
        >
          <button className="btn" onClick={reset}><FilePlus2 size={16} />{t('bill.new')}</button>
        </Receipt>
      )}
    </div>
  );
}
