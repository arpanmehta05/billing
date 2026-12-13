import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { formatINR } from '@bill/shared';
import type { Supplier, SupplierListResult } from '@bill/shared';
import { Truck } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

interface Props {
  value: string;
  onChange: (name: string) => void;
  picked: Supplier | null;
  onPick: (s: Supplier | null) => void;
  autoFocus?: boolean;
}

/** supplier name with suggestions from earlier purchases; picking one also shows what is still to pay them */
export default function SupplierField({ value, onChange, picked, onPick, autoFocus }: Props) {
  const { t } = useT();
  const listId = useId();
  const [hits, setHits] = useState<Supplier[]>([]);
  const [active, setActive] = useState(0);
  const [focus, setFocus] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const q = value.trim();
    if (!focus || picked || !q) { setHits([]); return; }
    const n = ++seq.current;
    const h = setTimeout(() => {
      api<SupplierListResult>('supplier:list', { search: q, limit: 6 })
        .then((r) => { if (n === seq.current) { setHits(r.rows); setActive(0); } })
        .catch(() => setHits([]));
    }, 150);
    return () => clearTimeout(h);
  }, [value, focus, picked]);

  const pick = (s: Supplier) => { onPick(s); setHits([]); };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(hits[active]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setHits([]);
    }
  };

  return (
    <div className="field sup-field">
      <label>{t('pur.supplier')}</label>
      <input className="input" value={value} autoFocus={autoFocus} autoComplete="off" spellCheck={false}
        role="combobox" aria-expanded={hits.length > 0} aria-controls={listId}
        onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => { setFocus(false); setHits([]); }, 150)} onKeyDown={onKey}
        onChange={(e) => { onChange(e.target.value); if (picked) onPick(null); }} />
      {hits.length > 0 && (
        <div className="hits card sup-hits" role="listbox" id={listId}>
          {hits.map((s, i) => (
            <button key={s.id} type="button" role="option" aria-selected={i === active} className={`hit${i === active ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(s)}>
              <span className="hit-main">
                <span className="hit-name">{s.name}</span>
                <span className="hit-alias">{[s.phone, s.gstin].filter(Boolean).join(' · ') || '—'}</span>
              </span>
              {s.balancePaise > 0 && <span className="hit-meta"><span className="hit-price due">{formatINR(s.balancePaise)}</span><span className="hit-stock">{t('sup.toPayShort')}</span></span>}
            </button>
          ))}
        </div>
      )}
      {picked && (
        <div className={`cust-picked${picked.balancePaise > 0 ? ' due' : ''}`}>
          <Truck size={14} />
          {picked.balancePaise > 0 ? <b>{t('sup.alreadyOwe')}: {formatINR(picked.balancePaise)}</b>
            : picked.balancePaise < 0 ? <b>{t('udhar.advance')}: {formatINR(-picked.balancePaise)}</b>
              : <span>{t('sup.nothingDue')}</span>}
        </div>
      )}
    </div>
  );
}
