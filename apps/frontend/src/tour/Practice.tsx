import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { ArrowLeft, ArrowRight, CircleCheckBig, Info, MousePointer2, RotateCcw, X } from 'lucide-react';
import { api } from '../api/client';
import { useT, type Key } from '../i18n';
import { act, find, selOf, sleep, type Action } from './act';
import { boxAround, placeCard, sameBox, type Box } from './place';
import { PRACTICE } from './practice-steps';
import type { TourPage } from './steps';

const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => e.offsetWidth > 0);
const reached = (until: string) => (until[0] === '!' ? !document.querySelector(until.slice(1)) : visible(until).length > 0);
const boxOf = (el: HTMLElement | undefined) => (el?.matches('input') ? el : el?.querySelector('input')) as HTMLInputElement | null | undefined;

/** the cursor is in some other box than the framed one */
const strayed = (i: number) => {
  const a = document.activeElement;
  return !!a?.matches('input, select, textarea') && !visible(PRACTICE[i].sel.join()).some((e) => e.contains(a));
};

/** watch: the app does the step. your: it is taken back and the shopkeeper does it. */
interface At { i: number; phase: 'watch' | 'your'; /** put shop and screen back to the moment before this step */ reset: boolean }

/**
 * Practice on a made-up shop, step by step: the app shows a step by doing it, takes it back, and then the shopkeeper
 * does the same step. While it is their turn only the framed part of the screen can be pressed.
 */
export default function Practice({ fresh, show, onEnd }: { fresh: boolean; show: (page: TourPage, mount: string) => void; onEnd: () => void }) {
  const { t, lang } = useT();
  const [at, setAt] = useState<At>({ i: 0, phase: 'watch', reset: false });
  /** the screen is being put back: no buttons for that moment */
  const [busy, setBusy] = useState(true);
  const [frame, setFrame] = useState(true);
  const [box, setBox] = useState<Box | null>(null);
  const [ok, setOk] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [hand, setHand] = useState<{ top: number; left: number; press?: boolean; label?: string } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nonce = useRef(0);
  const { i, phase } = at;
  const task = PRACTICE[i];
  const yours = phase === 'your';

  const end = useRef(onEnd);
  end.current = onEnd;
  const forward = useCallback((from: number) => {
    if (from + 1 < PRACTICE.length) setAt({ i: from + 1, phase: 'watch', reset: false });
    else end.current();
  }, []);

  useEffect(() => {
    let gone = false;
    const dead = () => gone;
    const s = PRACTICE[at.i];
    setBusy(true); setOk(false); setHand(null);

    const perform = async (actions: Action[]) => {
      for (const a of actions) {
        const el = await find(selOf(a), dead);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const spot = { top: r.top + r.height / 2, left: r.left + Math.min(r.width / 2, 90) };
        setHand(spot);
        await sleep(800);
        if (gone) return;
        const enter = typeof a === 'object' && 'enter' in a;
        setHand({ ...spot, press: true, label: enter ? 'Enter' : undefined });
        await sleep(enter ? 500 : 180);
        if (gone) return;
        await act(a, dead, 130);
        if (gone) return;
        setHand(spot);
      }
    };

    (async () => {
      await sleep(0); // flushSync is not allowed inside an effect
      if (gone) return;
      if (at.reset) {
        await api('app:practice', { load: s.before ? at.i - 1 : at.i });
        if (gone) return;
        flushSync(() => show(s.page, `practice${++nonce.current}`));
        for (const a of s.open ?? []) { await act(a, dead); if (gone) return; }
      } else {
        await api('app:practice', { save: at.i });
      }
      if (gone) return;
      const el = await find(s.sel[0], dead);
      if (gone) return;
      el?.scrollIntoView({ block: 'nearest' });
      setFrame(true);
      setBusy(false);
      if (at.phase === 'watch') {
        await sleep(1300); // time to read what is about to happen
        if (gone) return;
        await perform(s.demo);
        if (gone) return;
        setFrame(false); // the whole screen, to see what came of it
        await sleep(1500);
        if (!gone) setAt({ i: at.i, phase: 'your', reset: true });
        return;
      }
      // the cursor is already where they have to type or press
      const target = boxOf(el ?? undefined) ?? (el?.matches('button') ? el : el?.querySelector<HTMLElement>('button'));
      target?.focus();
      while (!gone) {
        if (reached(s.until)) return forward(at.i);
        // the page may move the cursor a moment later (to the quantity of a new line): what is typed must go in the frame
        if (strayed(at.i) && target?.isConnected) target.focus();
        if (s.filled) setOk(s.filled(boxOf(visible(s.sel[0])[0])?.value ?? ''));
        await sleep(60);
      }
    })().catch(() => { if (!gone) setBusy(false); });
    return () => { gone = true; };
  }, [at, show, forward]);

  // keep the frame on the button while the page loads, scrolls or grows (search results)
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const els = frame ? PRACTICE[i].sel.flatMap(visible) : [];
      const b = els.length ? boxAround(els) : null;
      setBox((o) => (b ? (sameBox(o, b) ? o : b) : o === null ? o : null));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, frame]);

  useLayoutEffect(() => { if (box && cardRef.current) setPos(placeCard(box, cardRef.current)); }, [box, i, phase, lang]);

  /** watching: straight to their turn. Their turn: on to the next step; what they have not done, the app does. */
  const next = async () => {
    if (busy) return;
    if (!yours) return setAt({ i, phase: 'your', reset: true });
    if (task.filled && ok) return forward(i);
    setBusy(true);
    for (const a of task.demo) await act(a, () => false);
    if (task.filled) forward(i); // the others go on by themselves once it is done
  };
  const back = () => { if (!busy && i > 0) setAt({ i: i - 1, phase: 'watch', reset: true }); };

  // Tab, Esc and shortcuts would leave the step; Enter in a filled box means "next"; while watching, keys do nothing
  const live = useRef({ next, ok, filled: false, yours, i });
  live.current = { next, ok, filled: !!task.filled, yours, i };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!e.isTrusted || cardRef.current?.contains(e.target as Node)) return; // the app's own keys pass
      const stop = () => { e.preventDefault(); e.stopPropagation(); };
      if (!live.current.yours || strayed(live.current.i) || e.key === 'Tab' || e.key === 'Escape' || e.ctrlKey || e.metaKey) stop();
      else if (e.key === 'Enter' && live.current.filled && (e.target as HTMLElement).tagName === 'INPUT') {
        stop();
        if (live.current.ok) live.current.next();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, []);

  const words = (s: string) => s.replace(/\{([\w.]+)\}/g, (_, k) => t(k as Key));
  const [title, text] = task[lang];
  const open = yours && !busy && box; // the hole in the wall

  return createPortal(
    <div className="tour practice">
      {box && <div className={`tour-ring${yours ? '' : ' watch'}`} style={box} />}
      {open ? (
        // four walls around the frame: everything else can be seen but not pressed
        <>
          <div className="practice-wall" style={{ top: 0, left: 0, right: 0, height: box.top }} />
          <div className="practice-wall" style={{ top: box.top + box.height, left: 0, right: 0, bottom: 0 }} />
          <div className="practice-wall" style={{ top: box.top, left: 0, width: box.left, height: box.height }} />
          <div className="practice-wall" style={{ top: box.top, left: box.left + box.width, right: 0, height: box.height }} />
        </>
      ) : <div className="practice-wall" style={{ inset: 0 }} />}
      {hand && <div className={`demo-hand${hand.press ? ' press' : ''}`} style={{ top: hand.top, left: hand.left }}><MousePointer2 size={34} />{hand.label && <span>{hand.label}</span>}</div>}
      <div className="tour-card" ref={cardRef} role="dialog" aria-live="polite" aria-labelledby="tour-title" data-phase={busy ? 'busy' : phase} style={{ ...pos, visibility: pos ? 'visible' : 'hidden' }}>
        <div className="tour-head">
          <span>{t('prac.badge')} · {i + 1}/{PRACTICE.length}</span>
          <button className="btn link" onClick={onEnd}><X size={16} />{t('prac.stop')}</button>
        </div>
        <span className={`phase ${phase}`}>{t(yours ? 'prac.your' : 'prac.watch')}</span>
        <b id="tour-title">{words(title)}</b>
        <p>{words(text)}</p>
        <div className="tour-foot">
          <button className="btn" disabled={busy || i === 0} onClick={back}><ArrowLeft size={18} />{t('tour.back')}</button>
          {yours && <button className="btn link again" disabled={busy} onClick={() => setAt({ i, phase: 'watch', reset: true })}><RotateCcw size={16} />{t('prac.replay')}</button>}
          <span className="tour-space" />
          <button className={`btn${ok ? ' primary' : ''}`} disabled={busy} onClick={next}>{t('tour.next')}<ArrowRight size={18} /></button>
        </div>
        <div className="practice-note"><Info size={16} />{t(fresh ? 'prac.noteFresh' : 'prac.noteReal')}</div>
      </div>
    </div>,
    document.body,
  );
}

/** practice is over and its entries are deleted */
export function PracticeDone({ fresh, onTour, onClose }: { fresh: boolean; onTour: () => void; onClose: () => void }) {
  const { t } = useT();
  return (
    <div className="overlay">
      <div className="modal welcome" role="dialog" aria-modal="true" aria-labelledby="prac-title">
        <div className="welcome-body welcome-done">
          <CircleCheckBig size={52} />
          <h2 id="prac-title">{t('prac.doneTitle')}</h2>
          <p>{t(fresh ? 'prac.doneFresh' : 'prac.doneReal')}</p>
          <button className="btn cta big" autoFocus onClick={onClose}>{t('prac.work')}</button>
          <button className="btn link" onClick={onTour}>{t('prac.tour')}</button>
        </div>
      </div>
    </div>
  );
}
