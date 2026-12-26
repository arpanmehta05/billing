import { useEffect, useId, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { expiryState, formatINR, itemLabel, sameName } from '@bill/shared';
import type { Product, ProductListResult } from '@bill/shared';
import { Plus, Search, TrendingUp } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';
import ExpiryTag from './ExpiryTag';

interface Props {
  onPick: (p: Product) => void;
  /** offers "add as a new item" when what was typed isn't in the list (billing) */
  onCreate?: (typed: string) => void;
  /** wording of that last row; default: new item on a bill */
  createText?: string;
  createHint?: string;
  placeholder: string;
  inputRef?: Ref<HTMLInputElement>;
  /** big billing-style box with a search icon */
  big?: boolean;
  /** show best sellers when the box is empty and focused (billing) */
  popular?: boolean;
  /** price shown on the right of each result: sale (billing) or purchase (stock in) */
  price?: 'sale' | 'purchase';
  autoFocus?: boolean;
}

const LIMIT = 8;

/**
 * Keyboard-first item search used by billing and purchase entry.
 * Type any words in any order (local words like "kohni" work), Arrow Up/Down to move, Enter to add, Esc to close.
 * An exact barcode still adds straight away for shops that do have barcodes.
 */
export default function ItemSearch({ onPick, onCreate, createText, createHint, placeholder, inputRef, big, popular, price = 'sale', autoFocus }: Props) {
  const { t } = useT();
  const listId = useId();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Product[]>([]);
  /** query the current hits belong to: Enter must never add a result of an older query */
  const [hitsFor, setHitsFor] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const seq = useRef(0);

  const fetchHits = async (query: string) => {
    const n = ++seq.current;
    const r = await api<ProductListResult>('product:list',
      query.trim() ? { search: query, limit: LIMIT } : { sort: 'popular', limit: LIMIT }).catch(() => ({ rows: [], total: 0 }));
    if (n !== seq.current) return null; // a newer keystroke already asked again
    setHits(r.rows); setHitsFor(query); setActive(0);
    return r.rows;
  };

  useEffect(() => {
    if (!open) return;
    if (!q.trim() && !popular) { setHits([]); setHitsFor(q); return; }
    const h = setTimeout(() => { fetchHits(q); }, q.trim() ? 120 : 0);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, open, popular]);

  const clear = () => { setQ(''); setHits([]); setHitsFor(null); setOpen(false); };
  const pick = (p: Product) => { clear(); onPick(p); };
  const create = (typed: string) => { clear(); onCreate?.(typed.replace(/\s+/g, ' ').trim()); };
  // last row of the list, unless exactly this item is already there
  const canCreate = !!onCreate && !!q.trim() && hitsFor === q && !hits.some((p) => sameName(itemLabel(p), q));
  const rowCount = hits.length + (canCreate ? 1 : 0);

  const onEnter = async () => {
    const query = q;
    if (!query.trim()) { if (hits[active]) pick(hits[active]); return; }
    const byCode = await api<Product | null>('product:byBarcode', query.trim()).catch(() => null);
    if (byCode) return pick(byCode);
    const rows = hitsFor === query ? hits : await fetchHits(query);
    const p = rows?.[hitsFor === query ? active : 0];
    if (p) pick(p);
    else if (rows && onCreate) create(query); // not in Items yet, or the "new item" row is chosen
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      if (!rowCount) return;
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + rowCount) % rowCount);
    } else if (e.key === 'Enter') {
      if (e.ctrlKey || e.metaKey) return; // Ctrl+Enter = save bill, handled by the page
      e.preventDefault();
      onEnter();
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  const showList = open && rowCount > 0;
  const notFound = open && !!q.trim() && hitsFor === q && rowCount === 0;
  const lowStock = (p: Product) => p.currentStock <= p.minStockAlert;

  return (
    <div className="scan">
      {big && <Search className="scan-icon" size={20} />}
      <input
        ref={inputRef} className={`input${big ? ' scan-input' : ''}`} value={q} placeholder={placeholder} autoFocus={autoFocus}
        role="combobox" aria-expanded={showList} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={showList ? `${listId}-${active}` : undefined} spellCheck={false} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKey}
      />
      {(showList || notFound) && (
        <div className="hits card" role="listbox" id={listId}>
          {!q.trim() && <div className="hits-head"><TrendingUp size={14} />{t('search.popular')}</div>}
          {hits.map((p, i) => (
            <button key={p.id} id={`${listId}-${i}`} type="button" role="option" aria-selected={i === active}
              className={`hit${i === active ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(p)}>
              <span className="hit-main">
                <span className="hit-name">{itemLabel(p)}</span>
                {(p.aliases || expiryState(p.expiryDate)) && (
                  <span className="hit-alias">{p.aliases} <ExpiryTag date={p.expiryDate} /></span>
                )}
              </span>
              <span className="hit-meta">
                <span className="hit-price">{formatINR(price === 'sale' ? p.salePricePaise : p.purchasePricePaise)}</span>
                <span className={lowStock(p) ? 'hit-stock low' : 'hit-stock'}>{p.currentStock} {p.unit}</span>
              </span>
            </button>
          ))}
          {canCreate && (
            <button id={`${listId}-${hits.length}`} type="button" role="option" aria-selected={active === hits.length}
              className={`hit hit-new${active === hits.length ? ' active' : ''}`}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(hits.length)} onClick={() => create(q)}>
              <Plus size={20} />
              <span className="hit-main">
                <span className="hit-name">{(createText ?? t('quick.row')).replace('{n}', () => q.trim())}</span>
                <span className="hit-alias">{createHint ?? t('quick.rowHint')}</span>
              </span>
            </button>
          )}
          {notFound && <div className="hits-empty">{t('bill.notFound')}: "{q.trim()}"</div>}
          {showList && <div className="hits-foot">{t('search.keys')}</div>}
        </div>
      )}
    </div>
  );
}
