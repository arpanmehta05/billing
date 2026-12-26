import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, SkipForward, X } from 'lucide-react';
import { useT, type Key } from '../i18n';
import { boxAround, placeCard, sameBox, type Box } from './place';
import { TOUR, type Action, type TourPage } from './steps';

interface Props {
  /** one screen only (from Settings), or every screen */
  only?: TourPage;
  /** draw this page fresh: a new mount key closes whatever form the step before had opened */
  show: (page: TourPage, mount: string) => void;
  /** finished = seen to the end, not stopped half-way */
  onClose: (finished: boolean) => void;
}

const WAIT_MS = 2000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NAV_KEY: Record<TourPage, Key> = {
  home: 'nav.home', billing: 'nav.billing', bills: 'nav.bills', udhaar: 'nav.udhaar', items: 'nav.items',
  purchases: 'nav.purchases', suppliers: 'nav.suppliers', reports: 'nav.reports', settings: 'nav.settings',
};
const steps = TOUR.flatMap((c) => c.steps.map((s, n) => ({ ...s, page: c.page, n, of: c.steps.length })));

async function find(sel: string, dead: () => boolean): Promise<HTMLElement | null> {
  for (const end = Date.now() + WAIT_MS; Date.now() < end && !dead(); await sleep(40)) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el && el.offsetWidth > 0 && !(el as HTMLButtonElement).disabled) return el;
  }
  return null;
}

/** the page is inert meanwhile, so nothing can really take the cursor: React is told instead */
async function act(a: Action, dead: () => boolean): Promise<boolean> {
  const el = await find(typeof a === 'string' ? a : 'type' in a ? a.type : a.focus, dead);
  if (!el || dead()) return false;
  if (typeof a === 'string') el.click();
  else if ('focus' in a) el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  else {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, a.text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return true;
}

/** Points at every button on the real screens, one at a time. Nothing behind it can be pressed, and the data is a sample shop. */
export default function Tour({ only, show, onClose }: Props) {
  const { t, lang } = useT();
  const first = only ? steps.findIndex((s) => s.page === only) : 0;
  const last = only ? first + steps[first].of - 1 : steps.length - 1;
  const [i, setI] = useState(first);
  const [ready, setReady] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const mounted = useRef('');
  const nonce = useRef(0);
  const dir = useRef(1);
  const step = steps[i];
  const isLast = i === last;

  const go = useCallback((to: number) => {
    if (to > last) return onClose(true);
    if (to < first) return;
    setI((from) => { dir.current = to < from ? -1 : 1; return to; });
  }, [first, last, onClose]);

  useEffect(() => {
    let gone = false;
    const dead = () => gone;
    const s = steps[i];
    setReady(false);
    (async () => {
      await sleep(0); // flushSync is not allowed inside an effect
      if (gone) return;
      const want = `${s.page}|${JSON.stringify(s.open ?? [])}`;
      let ok = true;
      if (mounted.current !== want) {
        mounted.current = '';
        flushSync(() => show(s.page, `tour${++nonce.current}`));
        for (const a of s.open ?? []) if (ok) ok = await act(a, dead);
        if (gone) return;
        if (ok) mounted.current = want;
      }
      const el = ok ? await find(s.sel, dead) : null;
      if (gone) return;
      if (!el) { // this shop's screen doesn't have it: carry on in the same direction
        console.warn('tour: not on screen', s.sel);
        const to = i + dir.current;
        if (to < first) dir.current = 1;
        go(to < first ? i + 1 : to);
        return;
      }
      for (const n of document.body.children) if (n !== rootRef.current) n.setAttribute('inert', '');
      const h = el.getBoundingClientRect().height;
      el.scrollIntoView({ block: h > window.innerHeight * 0.6 ? 'start' : 'center', inline: 'nearest' });
      target.current = el;
      setReady(true);
    })();
    return () => { gone = true; };
  }, [i, first, go, show]);

  useEffect(() => () => { document.querySelectorAll('body > [inert]').forEach((n) => n.removeAttribute('inert')); }, []);

  // the page may still be loading or scrolling: keep the ring on the button
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const tick = () => {
      const b = target.current && boxAround([target.current]);
      if (b) setBox((o) => (sameBox(o, b) ? o : b));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [ready, i]);

  // card beside the ring, wherever it fits; a very big target gets it in the corner
  useLayoutEffect(() => {
    const c = cardRef.current;
    if (!c || !box) return;
    setPos(placeCard(box, c));
  }, [box, i, lang]);

  const placed = !!pos; // a hidden button cannot take the cursor
  useEffect(() => { if (ready && placed) nextRef.current?.focus(); }, [ready, placed, i]);

  // Esc, Ctrl+Enter and the rest must not reach the page behind
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); onClose(false); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); if (ready) go(i + (e.key === 'ArrowRight' ? 1 : -1)); }
      else if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [ready, i, go, onClose]);

  const words = (s: string) => s.replace(/\{([\w.]+)\}/g, (_, k) => t(k as Key));
  const nextPage = steps.findIndex((s, n) => n > i && s.page !== step.page);
  const [title, text] = step[lang];

  return createPortal(
    <div className="tour" ref={rootRef}>
      {box && <div className="tour-ring" style={box} />}
      <div className="tour-card" ref={cardRef} role="dialog" aria-live="polite" aria-labelledby="tour-title" style={{ ...pos, visibility: pos ? 'visible' : 'hidden' }}>
        <div className="tour-head">
          <span>{t(NAV_KEY[step.page])} · {step.n + 1}/{step.of}</span>
          <em>{t('tour.sample')}</em>
          <button className="btn link" onClick={() => onClose(false)} aria-label={t('tour.stop')} title={t('tour.stop')}><X size={18} /></button>
        </div>
        <b id="tour-title">{words(title)}</b>
        <p>{words(text)}</p>
        <div className="tour-foot">
          {!only && nextPage > 0 && <button className="btn link" disabled={!ready} onClick={() => go(nextPage)}><SkipForward size={16} />{t('tour.skipPage')}</button>}
          <span className="tour-space" />
          {i > first && <button className="btn" disabled={!ready} onClick={() => go(i - 1)} aria-label={t('tour.back')} title={t('tour.back')}><ArrowLeft size={18} /></button>}
          <button ref={nextRef} className="btn primary" aria-disabled={!ready} onClick={() => ready && go(i + 1)}>
            {isLast ? <><Check size={18} />{t('tour.finish')}</> : <>{t('tour.next')}<ArrowRight size={18} /></>}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
