import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { PRINT_FORMATS, UPI_RE, isValidGstin } from '@bill/shared';
import type { PrintFormat, ShopSettings } from '@bill/shared';
import { ArrowLeft, ArrowRight, Check, CircleCheckBig, Hand, ImageUp, TriangleAlert } from 'lucide-react';
import { api } from '../api/client';
import { useT, type Lang } from '../i18n';
import Logo from './Logo';
import PaymentQr from './PaymentQr';
import { readQrPhoto } from './readQr';
import Invoice from './Invoice';
import { Thermal } from './Receipt';
import { sampleBill } from '../tour/demo';

const STEPS = ['lang', 'shop', 'gst', 'print', 'upi', 'done'] as const;
const LANGS: { id: Lang; name: string; hint: string }[] = [
  { id: 'hi', name: 'हिंदी', hint: 'सब कुछ हिंदी में' },
  { id: 'en', name: 'English', hint: 'Aasaan English aur Hinglish mein' },
];

/** the real bill, made small, with the shop's own name on it */
function PaperSample({ shop, format }: { shop: ShopSettings; format: PrintFormat }) {
  const bill = sampleBill(shop);
  return (
    <span className={`paper-sample ${format}`} aria-hidden="true">
      <span className="paper">{format === 'a4' ? <Invoice bill={bill} shop={shop} /> : <Thermal bill={bill} shop={shop} />}</span>
    </span>
  );
}

/** First start on a new laptop: language, shop, GST, printer and UPI QR, one small question at a time */
export default function Welcome({ onDone, onSkip }: { onDone: (withPractice: boolean) => void; onSkip: () => void }) {
  const { t, lang, setLang } = useT();
  const [n, setN] = useState(0);
  const [s, setS] = useState<ShopSettings | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** what came out of the QR photo */
  const [qrRead, setQrRead] = useState<'ok' | 'image' | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const step = STEPS[n];

  useEffect(() => {
    // "My Shop" is only the placeholder: let them type their own name
    api<ShopSettings>('settings:get').then((x) => setS({ ...x, shopName: '', scheme: 'unregistered' })).catch((e: Error) => setError(e.message));
  }, []);
  if (!s) return null;
  const set = (p: Partial<ShopSettings>) => { setS({ ...s, ...p }); setError(''); };
  const to = (k: number) => { setError(''); setN(k); };

  const registered = s.scheme !== 'unregistered';
  const gstinBad = registered && !isValidGstin(s.gstin);
  const upiBad = !!s.upiId && !UPI_RE.test(s.upiId.trim());
  const canNext = step === 'shop' ? !!s.shopName.trim() : step === 'gst' ? !gstinBad : step === 'upi' ? !upiBad && !busy : true;

  const onQr = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const r = await readQrPhoto(f);
      set({ paymentQr: r.image, showPaymentQr: true, ...(r.upiId && { upiId: r.upiId, upiName: r.upiName }) });
      setQrRead(r.upiId ? 'ok' : 'image');
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  const next = async (e: FormEvent) => {
    e.preventDefault();
    if (!canNext || busy) return;
    if (step !== 'upi') return to(n + 1);
    setBusy(true);
    try {
      await api('settings:update', { ...s, gstin: registered ? s.gstin : null });
      to(n + 1);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="overlay welcome-bg">
      <form className="modal welcome" onSubmit={next} role="dialog" aria-modal="true" aria-labelledby="wel-title">
        <div className="welcome-top">
          <Logo size={30} />
          {step !== 'done' && <span className="muted">{n + 1} / {STEPS.length - 1}</span>}
        </div>
        <div className="welcome-bar"><i style={{ width: `${((n + 1) / STEPS.length) * 100}%` }} /></div>
        <div className="welcome-body" key={step}>
          {step === 'lang' && (
            <>
              <h2 id="wel-title">भाषा चुनें · Bhasha chunein</h2>
              <div className="welcome-two">
                {LANGS.map((l, i) => (
                  <button key={l.id} type="button" autoFocus={i === 0} className={`opt${lang === l.id ? ' on' : ''}`} onClick={() => { setLang(l.id); to(1); }}>
                    <b>{l.name}</b><small>{l.hint}</small>
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 'shop' && (
            <>
              <h2 id="wel-title">{t('wel.shop')}</h2>
              <p>{t('wel.shopHint')}</p>
              <div className="field">
                <label htmlFor="wel-name">{t('wel.shopName')} <span className="req">*</span></label>
                <input id="wel-name" className="input" value={s.shopName} autoFocus autoComplete="off" onChange={(e) => set({ shopName: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="wel-phone">{t('bill.phone')}</label>
                <input id="wel-phone" className="input" inputMode="tel" value={s.phone ?? ''} autoComplete="off" onChange={(e) => set({ phone: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="wel-addr">{t('wel.address')}</label>
                <input id="wel-addr" className="input" value={s.address ?? ''} autoComplete="off" onChange={(e) => set({ address: e.target.value })} />
              </div>
            </>
          )}
          {step === 'gst' && (
            <>
              <h2 id="wel-title">{t('wel.gst')}</h2>
              <p>{t('wel.gstHint')}</p>
              <div className="welcome-two">
                <button type="button" className={`opt${registered ? '' : ' on'}`} onClick={() => set({ scheme: 'unregistered' })}><b>{t('wel.gstNo')}</b><small>{t('wel.gstNoHint')}</small></button>
                <button type="button" className={`opt${registered ? ' on' : ''}`} onClick={() => { if (!registered) set({ scheme: 'regular' }); }}><b>{t('wel.gstYes')}</b><small>{t('wel.gstYesHint')}</small></button>
              </div>
              {registered && (
                <>
                  <div className="field">
                    <label htmlFor="wel-gstin">{t('wel.gstin')}</label>
                    <input id="wel-gstin" className="input mono" value={s.gstin ?? ''} maxLength={15} autoFocus autoComplete="off" spellCheck={false}
                      onChange={(e) => set({ gstin: e.target.value.toUpperCase().replace(/\s/g, '') })} />
                    <div className={`hint${s.gstin?.length === 15 && gstinBad ? ' bad' : ''}`}>{s.gstin?.length === 15 && gstinBad ? t('gst.gstinBad') : t('wel.gstinHint')}</div>
                  </div>
                  <label className="toggle">
                    <input type="checkbox" checked={s.scheme === 'composition'} onChange={(e) => set({ scheme: e.target.checked ? 'composition' : 'regular' })} />
                    <span><b>{t('wel.composition')}</b><small>{t('wel.compositionHint')}</small></span>
                  </label>
                </>
              )}
            </>
          )}
          {step === 'print' && (
            <>
              <h2 id="wel-title">{t('wel.print')}</h2>
              <p>{t('wel.printHint')}</p>
              <div className="welcome-two">
                {PRINT_FORMATS.map((x) => (
                  <button key={x} type="button" className={`opt${s.printFormat === x ? ' on' : ''}`} onClick={() => set({ printFormat: x })}>
                    <b>{t(`wel.${x}` as const)}</b><small>{t(`wel.${x}Hint` as const)}</small>
                    <PaperSample shop={s} format={x} />
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 'upi' && (
            <>
              <h2 id="wel-title">{t('wel.upi')}</h2>
              <p>{t('wel.upiHint')}</p>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onQr} />
              <div className="welcome-qr">
                <div>
                  <button type="button" className="btn big" disabled={busy} onClick={() => fileRef.current?.click()}><ImageUp size={20} />{t(s.paymentQr ? 'settings.qrReplace' : 'wel.qrPhoto')}</button>
                  {qrRead && (
                    <div className={`hint ${qrRead === 'ok' ? 'ok-text' : 'warn-text'}`}>
                      {qrRead === 'ok' ? <Check size={15} /> : <TriangleAlert size={15} />} {t(qrRead === 'ok' ? 'wel.qrOk' : 'wel.qrImage')}
                    </div>
                  )}
                  <div className="field">
                    <label htmlFor="wel-upi">{t('wel.upiId')}</label>
                    <input id="wel-upi" className="input" value={s.upiId ?? ''} placeholder="shopname@okhdfcbank" spellCheck={false} autoComplete="off" aria-invalid={upiBad}
                      onChange={(e) => set({ upiId: e.target.value.trim() })} />
                    {upiBad && <div className="hint bad">{t('settings.upiBad')}</div>}
                  </div>
                </div>
                {(s.upiId && !upiBad || s.paymentQr) && <div className="paper qr-preview-paper"><PaymentQr shop={{ ...s, upiId: upiBad ? null : s.upiId }} amountPaise={0} /></div>}
              </div>
            </>
          )}
          {step === 'done' && (
            <div className="welcome-done">
              <CircleCheckBig size={52} />
              <h2 id="wel-title">{t('wel.done')}</h2>
              <p>{t('wel.doneHint')}</p>
              <button type="button" className="btn cta big" autoFocus onClick={() => onDone(true)}><Hand size={20} />{t('prac.start')}</button>
              <button type="button" className="btn link" onClick={() => onDone(false)}>{t('wel.straight')}</button>
            </div>
          )}
          {error && <div className="error">{error}</div>}
        </div>
        {step !== 'done' && (
          <div className="modal-foot">
            {n === 0
              ? <button type="button" className="btn link" onClick={onSkip}>{t('wel.later')}</button>
              : <button type="button" className="btn" onClick={() => to(n - 1)}><ArrowLeft size={18} />{t('tour.back')}</button>}
            <span className="tour-space" />
            {n > 0 && <button className="btn primary" disabled={!canNext || busy}>{t(step === 'upi' ? (s.upiId || s.paymentQr ? 'wel.save' : 'wel.saveNoUpi') : 'tour.next')}<ArrowRight size={18} /></button>}
          </div>
        )}
      </form>
    </div>
  );
}

/** asked once on a laptop that already has a shop in it (after the update that brought the practice) */
export function PracticeOffer({ onStart, onLater }: { onStart: () => void; onLater: () => void }) {
  const { t } = useT();
  return (
    <div className="overlay">
      <div className="modal welcome" role="dialog" aria-modal="true" aria-labelledby="offer-title">
        <div className="welcome-body welcome-done">
          <Hand size={48} />
          <h2 id="offer-title">{t('prac.offer')}</h2>
          <p>{t('prac.offerHint')}</p>
          <button className="btn cta big" autoFocus onClick={onStart}><Hand size={20} />{t('prac.start')}</button>
          <button className="btn link" onClick={onLater}>{t('tour.later')}</button>
        </div>
      </div>
    </div>
  );
}
