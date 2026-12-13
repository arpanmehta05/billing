import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { formatINR, formatShopDate } from '@bill/shared';
import type { Customer, CustomerListResult } from '@bill/shared';
import { UserRound } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

interface Props {
  name: string;
  phone: string;
  setName: (v: string) => void;
  setPhone: (v: string) => void;
  /** customer picked from the list (null after the name / mobile is changed by hand) */
  picked: Customer | null;
  onPick: (c: Customer | null) => void;
  requireName?: boolean;
  requirePhone?: boolean;
  phoneBad?: boolean;
}

/**
 * Name + mobile boxes for the bill. Typing in either suggests saved customers (repeat buyers, contractors on udhaar);
 * Up/Down + Enter or a click fills everything from the customer. New people are saved by the server on the first bill.
 */
export default function CustomerFields({ name, phone, setName, setPhone, picked, onPick, requireName, requirePhone, phoneBad }: Props) {
  const { t } = useT();
  const listId = useId();
  const [hits, setHits] = useState<Customer[]>([]);
  const [active, setActive] = useState(0);
  const [focus, setFocus] = useState<'name' | 'phone' | null>(null);
  const seq = useRef(0);
  const query = focus === 'phone' ? phone : focus === 'name' ? name : '';

  useEffect(() => {
    const q = query.trim();
    if (!focus || picked || q.replace(/\D/g, '').length < (focus === 'phone' ? 3 : 0) || (focus === 'name' && q.length < 1)) {
      setHits([]);
      return;
    }
    const n = ++seq.current;
    const h = setTimeout(() => {
      api<CustomerListResult>('customer:list', { search: q, limit: 6, sort: 'name' })
        .then((r) => { if (n === seq.current) { setHits(r.rows); setActive(0); } })
        .catch(() => setHits([]));
    }, 150);
    return () => clearTimeout(h);
  }, [query, focus, picked]);

  const pick = (c: Customer) => { onPick(c); setHits([]); };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === 'Enter' && !e.ctrlKey) {
      e.preventDefault();
      pick(hits[active]);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setHits([]);
    }
  };
  const blur = () => setTimeout(() => { setFocus(null); setHits([]); }, 150);
  const show = hits.length > 0;

  return (
    <div className="cust-fields">
      <div className="two">
        <div className="field">
          <label>{t('bill.customer')}{requireName && <span className="req">*</span>}</label>
          <input className="input" value={name} autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded={show && focus === 'name'} aria-controls={listId}
            onFocus={() => setFocus('name')} onBlur={blur} onKeyDown={onKey}
            onChange={(e) => { setName(e.target.value); if (picked) onPick(null); }} />
        </div>
        <div className="field">
          <label>{t('bill.phone')}{requirePhone && <span className="req">*</span>}</label>
          <input className="input" value={phone} inputMode="tel" maxLength={16} aria-invalid={phoneBad} autoComplete="off"
            role="combobox" aria-expanded={show && focus === 'phone'} aria-controls={listId}
            onFocus={() => setFocus('phone')} onBlur={blur} onKeyDown={onKey}
            onChange={(e) => { setPhone(e.target.value); if (picked) onPick(null); }} />
          {phoneBad && <div className="hint bad">{t('bill.phoneBad')}</div>}
        </div>
      </div>
      {show && (
        <div className="hits card cust-hits" role="listbox" id={listId}>
          {hits.map((c, i) => (
            <button key={c.id} type="button" role="option" aria-selected={i === active} className={`hit${i === active ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(c)}>
              <span className="hit-main">
                <span className="hit-name">{c.name}</span>
                <span className="hit-alias">{c.phone ?? '—'}{c.address ? ` · ${c.address}` : ''}</span>
              </span>
              {c.balancePaise > 0 && <span className="hit-meta"><span className="hit-price due">{formatINR(c.balancePaise)}</span><span className="hit-stock">{t('udhar.due')}</span></span>}
            </button>
          ))}
        </div>
      )}
      {picked && (
        <div className={`cust-picked${picked.balancePaise > 0 ? ' due' : ''}`}>
          <UserRound size={14} />
          <span>{t('cust.saved')}</span>
          {picked.balancePaise > 0 && (
            <b>{t('udhar.previous')}: {formatINR(picked.balancePaise)}{picked.oldestDue ? ` · ${t('udhar.since')} ${formatShopDate(picked.oldestDue)}` : ''}</b>
          )}
          {picked.balancePaise < 0 && <b>{t('udhar.advance')}: {formatINR(-picked.balancePaise)}</b>}
        </div>
      )}
    </div>
  );
}
