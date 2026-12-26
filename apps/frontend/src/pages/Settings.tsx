import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { CUSTOMER_MODES, GST_STATES, PRINT_FORMATS, UPI_RE, formatShopDate, isValidGstin } from '@bill/shared';
import type { PrintFormat, ShopSettings, TaxCheck } from '@bill/shared';
import { api } from '../api/client';
import { ArrowRight, Check, ImageUp, Hand, Info, Play, QrCode, Save, Trash2 } from 'lucide-react';
import { readQrPhoto } from '../components/readQr';
import { TOUR, type TourPage } from '../tour/steps';
import PaymentQr from '../components/PaymentQr';
import BackupSection from '../components/BackupSection';
import { useT } from '../i18n';
import { applyTheme, savedTheme } from '../theme';

/** tour: name the guided tour points at */
function Section({ title, desc, tour, children }: { title: string; desc: string; tour: string; children: ReactNode }) {
  return (
    <section className="sec">
      <div className="sec-info" data-tour={tour}>
        <h3>{title}</h3>
        <p>{desc}</p>
      </div>
      <div className="sec-body">{children}</div>
    </section>
  );
}

/** Indian financial year for the bill-number example: Apr-Mar */
const fyNow = () => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };

export default function Settings({ go, startTour, startPractice }: { go?: (page: 'items', filter: 'tax') => void; startTour: (only?: TourPage) => void; startPractice: () => void }) {
  const { t } = useT();
  const [s, setS] = useState<ShopSettings | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState(savedTheme);
  const [tax, setTax] = useState<TaxCheck | null>(null);

  useEffect(() => {
    api<ShopSettings>('settings:get').then(setS).catch((e: Error) => setError(e.message));
    api<TaxCheck>('product:taxCheck').then(setTax).catch(() => {});
  }, []);
  if (!s) return error ? <div className="error">{error}</div> : null;
  const set = <K extends keyof ShopSettings>(k: K, v: ShopSettings[K]) => { setS({ ...s, [k]: v }); setMsg(''); };
  const state = GST_STATES[s.gstin?.slice(0, 2) ?? ''];
  const registered = s.scheme !== 'unregistered';
  const gstinBad = (s.gstin?.length ?? 0) === 15 && !isValidGstin(s.gstin);
  const fy = fyNow();

  const upiBad = !!s.upiId && !UPI_RE.test(s.upiId.trim());
  const onQrFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const r = await readQrPhoto(f);
      setS({ ...s, paymentQr: r.image, ...(r.upiId && { upiId: r.upiId, upiName: r.upiName }) });
      setMsg('');
    } catch (err) { setError((err as Error).message); }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    try { setS(await api<ShopSettings>('settings:update', s)); setMsg(t('settings.saved')); setError(''); }
    catch (err) { setError((err as Error).message); setMsg(''); }
  };

  return (
    <div className="page">
      <div className="page-head"><div><h1>{t('settings.title')}</h1><p>{t('settings.subtitle')}</p></div></div>
      <form className="card settings" onSubmit={save}>
        <Section title={t('tour.sec')} desc={t('tour.desc')} tour="set-tour">
          <div className="chips">
            <button type="button" className="btn primary" onClick={() => startTour()}><Play size={16} />{t('tour.all')}</button>
            <button type="button" className="btn" onClick={startPractice}><Hand size={16} />{t('prac.start')}</button>
          </div>
          <div className="hint">{t('prac.setHint')}</div>
          <div className="tour-pick">
            <span className="muted">{t('tour.one')}</span>
            <div className="chips">
              {TOUR.map((c) => <button key={c.page} type="button" className="chip" onClick={() => startTour(c.page)}>{t(`nav.${c.page}` as const)}</button>)}
            </div>
          </div>
        </Section>

        <Section title={t('theme.sec')} desc={t('theme.desc')} tour="set-theme">
          <div className="seg fit" role="group" aria-label={t('theme.sec')}>
            {(['dark', 'light'] as const).map((x) => (
              <button key={x} type="button" className={theme === x ? 'on' : ''} aria-pressed={theme === x}
                onClick={() => { applyTheme(x); setTheme(x); }}>{t(`theme.${x}` as const)}</button>
            ))}
          </div>
        </Section>

        <Section title={t('settings.sec.shop')} desc={t('settings.sec.shopDesc')} tour="set-shop">
          <div className="grid2">
            <div className="field span2">
              <label>{t('settings.shopName')}</label>
              <input className="input" value={s.shopName} onChange={(e) => set('shopName', e.target.value)} required />
            </div>
            <div className="field">
              <label>{t('settings.phone')}</label>
              <input className="input" value={s.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
            </div>
            <div className="field">
              <label>{t('settings.email')}</label>
              <input className="input" type="email" value={s.email ?? ''} onChange={(e) => set('email', e.target.value)} />
            </div>
            <div className="field span2">
              <label>{t('settings.address')}</label>
              <input className="input" value={s.address ?? ''} onChange={(e) => set('address', e.target.value)} />
            </div>
            <div className="field span2">
              <label>{t('settings.dealsIn')}</label>
              <input className="input" value={s.dealsIn ?? ''} onChange={(e) => set('dealsIn', e.target.value)} />
            </div>
          </div>
        </Section>

        <Section title={t('gst.sec')} desc={t('gst.secDesc')} tour="set-gst">
          <div className="grid2">
            <div className="span2 opts gst-opts">
              {(['unregistered', 'regular', 'composition'] as const).map((x) => (
                <button key={x} type="button" className={`opt${s.scheme === x ? ' on' : ''}`} onClick={() => set('scheme', x)}>
                  <b>{t(`gst.opt.${x}` as const)}</b>
                  <small>{t(`gst.optDesc.${x}` as const)}</small>
                </button>
              ))}
            </div>
            <div className="field">
              <label>{t('settings.gstin')}{registered && <span className="req"> *</span>}</label>
              <input className="input mono" value={s.gstin ?? ''} maxLength={15} required={registered} placeholder={registered ? '' : t('f.optional')}
                onChange={(e) => set('gstin', e.target.value.toUpperCase().replace(/\s/g, ''))} />
              <div className={`hint${gstinBad ? ' bad' : ''}`}>
                {gstinBad ? t('gst.gstinBad') : state ? `${state} (${s.gstin?.slice(0, 2)})` : t('settings.gstinHint')}
              </div>
            </div>
            <div className="field">
              <label>{t('settings.pan')}</label>
              <input className="input" value={s.pan ?? ''} maxLength={10} onChange={(e) => set('pan', e.target.value.toUpperCase())} />
            </div>
            {registered && (
              <div className="field">
                <label>{t('gst.from')}</label>
                <input className="input" type="date" value={s.gstFrom ?? ''} onChange={(e) => set('gstFrom', e.target.value || null)} />
                <div className="hint">{t('gst.fromHint')}</div>
              </div>
            )}
            <div className="field">
              <label>{t('gst.prefix')}</label>
              <input className="input mono" value={s.billPrefix ?? ''} maxLength={3} placeholder={t('f.optional')}
                onChange={(e) => set('billPrefix', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') || null)} />
              <div className="hint">{t('gst.prefixHint').replace('{n}', `${s.billPrefix ? `${s.billPrefix}/` : ''}${fy}/0001`)}</div>
            </div>
            {registered && (
              <div className="span2 gst-note">
                <Info size={16} />
                <span>{(s.scheme === 'regular' ? t('gst.noteRegular') : t('gst.noteComposition')).replace('{d}', s.gstFrom ? formatShopDate(s.gstFrom) : t('gst.today'))}</span>
              </div>
            )}
            {tax && tax.total > 0 && (
              <div className={`span2 gst-check${tax.noHsn || tax.zeroGst ? ' todo' : ''}`}>
                <div>
                  <b>{t('gst.ready')}</b>
                  <small>
                    {tax.noHsn || tax.zeroGst
                      ? [tax.noHsn ? t('gst.noHsn').replace('{n}', String(tax.noHsn)) : '', tax.zeroGst ? t('gst.zeroGst').replace('{n}', String(tax.zeroGst)) : ''].filter(Boolean).join(' · ')
                      : t('gst.allSet').replace('{n}', String(tax.total))}
                  </small>
                </div>
                {(tax.noHsn > 0 || tax.zeroGst > 0) && go && (
                  <button type="button" className="btn" onClick={() => go('items', 'tax')}>{t('gst.fixItems')}<ArrowRight size={14} /></button>
                )}
              </div>
            )}
            <label className="span2 toggle">
              <input type="checkbox" checked={s.priceInclusive} onChange={(e) => set('priceInclusive', e.target.checked)} />
              <span>
                <b>{t('settings.inclusive')}</b>
                <small>{t('settings.inclusiveHint')}</small>
              </span>
            </label>
          </div>
        </Section>

        <Section title={t('settings.sec.billing')} desc={t('settings.sec.billingDesc')} tour="set-billing">
          <div className="grid2">
            <div className="span2 opts">
              {CUSTOMER_MODES.map((x) => (
                <button key={x} type="button" className={`opt${s.customerMode === x ? ' on' : ''}`} onClick={() => set('customerMode', x)}>
                  <b>{t(`cust.${x}` as const)}</b>
                  <small>{t(`cust.${x}Desc` as const)}</small>
                </button>
              ))}
            </div>
            <label className="toggle">
              <input type="checkbox" checked={s.requireName} onChange={(e) => set('requireName', e.target.checked)} />
              <span><b>{t('cust.reqName')}</b><small>{t('cust.reqNameDesc')}</small></span>
            </label>
            <label className="toggle">
              <input type="checkbox" checked={s.requirePhone} onChange={(e) => set('requirePhone', e.target.checked)} />
              <span><b>{t('cust.reqPhone')}</b><small>{t('cust.reqPhoneDesc')}</small></span>
            </label>
          </div>
        </Section>

        <Section title={t('settings.sec.print')} desc={t('settings.sec.printDesc')} tour="set-print">
          <div className="grid2">
            <div className="span2 opts">
              {PRINT_FORMATS.map((x) => (
                <button key={x} type="button" className={`opt${s.printFormat === x ? ' on' : ''}`} onClick={() => set('printFormat', x as PrintFormat)}>
                  <b>{t(`format.${x}`)}</b>
                  <small>{t(`format.${x}Desc`)}</small>
                </button>
              ))}
            </div>
            <div className="field span2">
              <label>{t('settings.bank')}</label>
              <textarea className="input" rows={3} value={s.bankDetails ?? ''} onChange={(e) => set('bankDetails', e.target.value)} />
              <div className="hint">{t('settings.bankHint')}</div>
            </div>
            <div className="field span2">
              <label>{t('settings.terms')}</label>
              <textarea className="input" rows={4} value={s.terms ?? ''} onChange={(e) => set('terms', e.target.value)} />
            </div>
          </div>
        </Section>


        <Section title={t('settings.sec.qr')} desc={t('settings.sec.qrDesc')} tour="set-qr">
          <div className="grid2">
            <div className="field">
              <label>{t('settings.upiId')}</label>
              <input className="input" value={s.upiId ?? ''} placeholder="shopname@okhdfcbank" spellCheck={false}
                onChange={(e) => set('upiId', e.target.value.trim())} aria-invalid={upiBad} />
              <div className={`hint${upiBad ? ' bad' : ''}`}>{upiBad ? t('settings.upiBad') : t('settings.upiHint')}</div>
            </div>
            <div className="field">
              <label>{t('settings.upiName')}</label>
              <input className="input" value={s.upiName ?? ''} placeholder={s.shopName} onChange={(e) => set('upiName', e.target.value)} />
            </div>
            <div className="field span2">
              <label>{t('settings.qrImage')}</label>
              <div className="qr-upload">
                <div className="qr-thumb">
                  {s.paymentQr ? <img src={s.paymentQr} alt="" /> : <QrCode size={36} strokeWidth={1.5} />}
                </div>
                <div className="qr-upload-actions">
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onQrFile} />
                  <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                    <ImageUp size={16} />{s.paymentQr ? t('settings.qrReplace') : t('settings.qrUpload')}
                  </button>
                  {s.paymentQr && (
                    <button type="button" className="btn link danger" onClick={() => set('paymentQr', null)}><Trash2 size={14} />{t('delete')}</button>
                  )}
                  <div className="hint">{t('settings.qrImageHint')}</div>
                </div>
              </div>
            </div>
            <label className="span2 toggle">
              <input type="checkbox" checked={s.showPaymentQr} onChange={(e) => set('showPaymentQr', e.target.checked)} />
              <span>
                <b>{t('settings.showQr')}</b>
                <small>{s.upiId ? t('settings.showQrUpi') : t('settings.showQrImage')}</small>
              </span>
            </label>
            {s.showPaymentQr && (s.upiId && !upiBad || s.paymentQr) && (
              <div className="span2 qr-preview">
                <span className="muted">{t('settings.qrPreview')}</span>
                <div className="paper qr-preview-paper"><PaymentQr shop={{ ...s, upiId: upiBad ? null : s.upiId }} amountPaise={0} /></div>
              </div>
            )}
          </div>
        </Section>

        <div className="savebar">
          {error && <span className="savebar-err">{error}</span>}
          {msg && <span className="savebar-ok"><Check size={16} strokeWidth={2.5} /> {msg}</span>}
          <button className="btn primary" type="submit"><Save size={16} />{t('save')}</button>
        </div>
      </form>
      <BackupSection />
    </div>
  );
}
