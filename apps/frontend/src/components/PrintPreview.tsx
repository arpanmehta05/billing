import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api/client';
import { useT } from '../i18n';
import { Check, Printer, FileDown, X } from 'lucide-react';

interface Props {
  title: string;
  subtitle?: string;
  /** PDF file name, e.g. the bill number */
  pdfName: string;
  /** A4 page, else 80 mm roll */
  a4: boolean;
  onClose: () => void;
  /** extra toolbar buttons (New bill, Cancel bill) */
  actions?: ReactNode;
  /** strip under the toolbar, e.g. negative stock warning */
  notice?: ReactNode;
  /** re-measure the page when this changes */
  deps?: unknown;
  /** the printable page */
  children: ReactNode;
}

/** Full-screen preview with Print / Save PDF, used for bills and customer statements. */
export default function PrintPreview({ title, subtitle, pdfName, a4, onClose, actions, notice, deps, children }: Props) {
  const { t } = useT();
  const W = a4 ? 794 : 340; // A4 at 96dpi / 80mm roll
  const bodyRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(true);
  const [size, setSize] = useState({ scale: 1, h: 0 });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useLayoutEffect(() => {
    const body = bodyRef.current!;
    const inner = innerRef.current!;
    const calc = () => {
      const h = inner.offsetHeight;
      const s = Math.min(1, (body.clientWidth - 48) / W, (body.clientHeight - 48) / h);
      setSize({ scale: fit ? Math.max(0.35, s) : 1, h });
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(body);
    return () => ro.disconnect();
  }, [fit, W, deps]);

  const print = async () => {
    setErr(''); setMsg('');
    if (!window.api) return window.print();
    try { await api('print:bill', { mode: 'print', format: a4 ? 'a4' : 'thermal' }); } catch (e) { setErr(`${t('bill.printFailed')}: ${(e as Error).message}`); }
  };
  const savePdf = async () => {
    setErr(''); setMsg('');
    try {
      const r = await api<{ path: string } | null>('print:bill', { mode: 'pdf', name: pdfName, format: a4 ? 'a4' : 'thermal', heightPx: size.h });
      if (r) setMsg(`${t('bill.pdfSaved')}: ${r.path}`);
    } catch (e) { setErr((e as Error).message); }
  };

  // keep the latest handlers for the key listener
  const act = useRef({ print, onClose });
  act.current = { print, onClose };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') act.current.onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); act.current.print(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  // Portal to <body>: print CSS hides #root (the whole app) and the page flows normally, so long bills
  // continue on page 2 instead of being clipped. @page follows the chosen format, nothing else.
  return createPortal(
    <div className="preview-overlay">
      <style>{a4 ? '@page { size: A4; margin: 10mm; }' : '@page { size: 80mm auto; margin: 3mm; }'}</style>
      <div className="preview">
        <div className="preview-bar">
          <div className="preview-title">
            <b>{title}</b>
            <span className="muted">{subtitle}</span>
          </div>
          <div className="preview-actions">
            <div className="seg">
              <button className={fit ? 'on' : ''} onClick={() => setFit(true)}>{t('preview.fit')}</button>
              <button className={!fit ? 'on' : ''} onClick={() => setFit(false)}>{t('preview.actual')}</button>
            </div>
            {actions}
            <button className="btn" onClick={savePdf}><FileDown size={16} />{t('bill.savePdf')}</button>
            <button className="btn primary" onClick={print}><Printer size={16} />{t('bill.print')} <kbd>Ctrl+P</kbd></button>
            <button className="btn icon" onClick={onClose} aria-label={t('close')} title={t('close')}><X size={18} /></button>
          </div>
        </div>
        {(notice || msg || err) && (
          <div className="preview-notes">
            {notice}
            {msg && <span className="ok"><Check size={16} /> {msg}</span>}
            {err && <span className="bad">{err}</span>}
          </div>
        )}
        <div className="preview-body" ref={bodyRef}>
          <div className="paper-wrap" style={{ width: W * size.scale, height: size.h * size.scale }}>
            <div className="paper-inner" ref={innerRef} style={{ width: W, transform: `scale(${size.scale})` }}>
              <div className="paper">{children}</div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
