import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CircleCheckBig, Hand, Info, X } from 'lucide-react';
import { useT, type Key } from '../i18n';
import { boxAround, placeCard, sameBox, type Box } from './place';
import { PRACTICE } from './practice-steps';

const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => e.offsetWidth > 0);
const reached = (until: string) => (until[0] === '!' ? !document.querySelector(until.slice(1)) : visible(until).length > 0);
/** nothing to frame for this long: let them go on instead of being stuck */
const STUCK_MS = 4000;

/**
 * Hands-on practice: the real screens on a made-up shop. The shopkeeper does every step; the card says what to do,
 * and only the framed part of the screen can be pressed.
 */
export default function Practice({ fresh, onEnd }: { fresh: boolean; onEnd: () => void }) {
  const { t, lang } = useT();
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [ok, setOk] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const end = useRef(onEnd);
  end.current = onEnd;
  const task = PRACTICE[i];

  useEffect(() => {
    let raf = 0;
    let focused = false;
    let lastSeen = Date.now();
    setOk(false); setStuck(false);
    const tick = () => {
      if (reached(task.until)) {
        if (i + 1 < PRACTICE.length) setI(i + 1);
        else end.current();
        return;
      }
      const els = task.sel.flatMap(visible);
      if (els.length) {
        lastSeen = Date.now();
        if (!focused) {
          focused = true;
          els[0].scrollIntoView({ block: 'nearest' });
          // the cursor is already where they have to type or press
          const f = els[0].matches('input,button') ? els[0] : els[0].querySelector<HTMLElement>('input') ?? els[0].querySelector<HTMLElement>('button');
          f?.focus();
        }
        const b = boxAround(els);
        setBox((o) => (sameBox(o, b) ? o : b));
        if (task.filled) {
          const input = els[0].matches('input') ? els[0] : els[0].querySelector('input');
          setOk(task.filled((input as HTMLInputElement | null)?.value ?? ''));
        }
      } else if (Date.now() - lastSeen > STUCK_MS) setStuck(true);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, task]);

  useLayoutEffect(() => { if (box && cardRef.current) setPos(placeCard(box, cardRef.current)); }, [box, i, lang, ok, stuck]);

  const canNext = stuck || (!!task.filled && ok);
  const next = () => (i + 1 < PRACTICE.length ? setI(i + 1) : onEnd());

  // Tab, Esc and shortcuts would leave the step; Enter in a filled box means "next"
  const live = useRef({ canNext, next, filled: !!task.filled });
  live.current = { canNext, next, filled: !!task.filled };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (cardRef.current?.contains(e.target as Node)) return;
      if (e.key === 'Tab' || e.key === 'Escape' || e.ctrlKey || e.metaKey) { e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Enter' && live.current.filled && (e.target as HTMLElement).tagName === 'INPUT') {
        e.preventDefault(); e.stopPropagation();
        if (live.current.canNext) live.current.next();
      }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, []);

  const words = (s: string) => s.replace(/\{([\w.]+)\}/g, (_, k) => t(k as Key));
  const [title, text] = task[lang];
  const b = box ?? { top: 0, left: 0, width: 0, height: 0 };

  return createPortal(
    <div className="tour practice">
      {box && <div className="tour-ring" style={box} />}
      {/* four walls around the frame: everything else on the screen can be seen but not pressed */}
      <div className="practice-wall" style={{ top: 0, left: 0, right: 0, height: b.top }} />
      <div className="practice-wall" style={{ top: b.top + b.height, left: 0, right: 0, bottom: 0 }} />
      <div className="practice-wall" style={{ top: b.top, left: 0, width: b.left, height: b.height }} />
      <div className="practice-wall" style={{ top: b.top, left: b.left + b.width, right: 0, height: b.height }} />
      <div className="tour-card" ref={cardRef} role="dialog" aria-live="polite" aria-labelledby="tour-title" style={{ ...pos, visibility: pos ? 'visible' : 'hidden' }}>
        <div className="tour-head">
          <span>{t('prac.badge')} · {i + 1}/{PRACTICE.length}</span>
          <button className="btn link" onClick={onEnd}><X size={16} />{t('prac.stop')}</button>
        </div>
        <b id="tour-title">{words(title)}</b>
        <p>{words(text)}</p>
        {(task.filled || stuck) && (
          <div className="tour-foot">
            <span className="tour-space" />
            <button className="btn primary" disabled={!canNext} onClick={next}>{t('tour.next')}<ArrowRight size={18} /></button>
          </div>
        )}
        <div className="practice-note"><Info size={16} />{t(fresh ? 'prac.noteFresh' : 'prac.noteReal')}</div>
      </div>
    </div>,
    document.body,
  );
}

/** try: offered when the tour is over. done: practice is finished and its entries are deleted. */
export function PracticeCard({ kind, fresh, onStart, onClose }: { kind: 'try' | 'done'; fresh: boolean; onStart: () => void; onClose: () => void }) {
  const { t } = useT();
  const done = kind === 'done';
  return (
    <div className="overlay">
      <div className="modal welcome" role="dialog" aria-modal="true" aria-labelledby="prac-title">
        <div className="welcome-body welcome-done">
          {done ? <CircleCheckBig size={52} /> : <Hand size={48} />}
          <h2 id="prac-title">{t(done ? 'prac.doneTitle' : 'prac.tryTitle')}</h2>
          <p>{t(!done ? 'prac.tryHint' : fresh ? 'prac.doneFresh' : 'prac.doneReal')}</p>
          <button className="btn cta big" autoFocus onClick={done ? onClose : onStart}>{t(done ? 'prac.work' : 'prac.start')}</button>
          <button className="btn link" onClick={done ? onStart : onClose}>{t(done ? 'prac.again' : 'wel.straight')}</button>
        </div>
      </div>
    </div>
  );
}
