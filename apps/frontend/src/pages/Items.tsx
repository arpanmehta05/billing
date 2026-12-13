import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES, formatINR } from '@bill/shared';
import type { Category, Product, ProductListResult } from '@bill/shared';
import { api } from '../api/client';
import { Pencil, Plus, Trash2, TriangleAlert, ChevronLeft, ChevronRight, FileUp, CalendarClock, FileWarning } from 'lucide-react';
import { useT } from '../i18n';
import ItemForm from '../components/ItemForm';
import ImportItems from '../components/ImportItems';
import ExpiryTag from '../components/ExpiryTag';

const LIMIT = 25;

export type ItemsFilter = 'expiring' | 'tax';

export default function Items({ initialFilter }: { initialFilter?: ItemsFilter | null }) {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [expOnly, setExpOnly] = useState(initialFilter === 'expiring');
  const [taxOnly, setTaxOnly] = useState(initialFilter === 'tax');
  const [category, setCategory] = useState<Category | 'none' | ''>('');
  const [importing, setImporting] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ProductListResult>({ rows: [], total: 0 });
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<ProductListResult>('product:list', { search, lowStock: lowOnly, expiring: expOnly, missingTax: taxOnly, category: category || undefined, page, limit: LIMIT })
      .then((d) => { setData(d); setError(''); })
      .catch((e: Error) => setError(e.message));
  }, [search, lowOnly, expOnly, taxOnly, category, page]);

  useEffect(() => {
    const h = setTimeout(load, 200); // debounce typing
    return () => clearTimeout(h);
  }, [load]);

  const remove = async (p: Product) => {
    if (!confirm(t('items.confirmDelete'))) return;
    await api('product:delete', p.id).catch((e: Error) => setError(e.message));
    load();
  };

  const pages = Math.max(1, Math.ceil(data.total / LIMIT));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('items.title')}</h1>
          <p>{t('items.subtitle')}</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={() => setImporting(true)}><FileUp size={16} />{t('imp.button')}</button>
          <button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} strokeWidth={2.5} />{t('items.add')}</button>
        </div>
      </div>

      <div className="toolbar">
        <input className="input" placeholder={t('items.search')} value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <select className="select cat-filter" value={category} aria-label={t('f.category')}
          onChange={(e) => { setCategory(e.target.value as Category | 'none' | ''); setPage(1); }}>
          <option value="">{t('cat.all')}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}` as const)}</option>)}
          <option value="none">{t('cat.none')}</option>
        </select>
        <button className={`chip${lowOnly ? ' on' : ''}`} onClick={() => { setLowOnly(!lowOnly); setPage(1); }}>
          <TriangleAlert size={14} />{t('items.lowOnly')}
        </button>
        <button className={`chip${expOnly ? ' on' : ''}`} onClick={() => { setExpOnly(!expOnly); setPage(1); }}>
          <CalendarClock size={14} />{t('exp.filter')}
        </button>
        <button className={`chip${taxOnly ? ' on' : ''}`} onClick={() => { setTaxOnly(!taxOnly); setPage(1); }}>
          <FileWarning size={14} />{t('gst.filter')}
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('col.name')}</th><th>{t('f.size')}</th><th>{t('f.category')}</th><th>{t('col.hsn')}</th><th>{t('col.unit')}</th>
              <th className="num">{t('col.price')}</th><th className="num">{t('col.gst')}</th>
              <th className="num">{t('col.stock')}</th><th className="num">{t('col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((p) => (
              <tr key={p.id}>
                <td>{p.name}{p.aliases && <div className="hint">{p.aliases}</div>}<ExpiryTag date={p.expiryDate} always={expOnly} /></td>
                <td>{p.size ?? <span className="muted">—</span>}</td>
                <td className="muted">{p.category ? t(`cat.${p.category}` as const) : '—'}</td>
                <td className={p.hsn?.trim() ? 'muted' : taxOnly ? 'bad-text' : 'muted'}>{p.hsn?.trim() || '—'}</td>
                <td className="muted">{p.unit}</td>
                <td className="num">{formatINR(p.salePricePaise)}</td>
                <td className={`num${taxOnly && p.gstRate === 0 ? ' bad-text' : ''}`}>{p.gstRate}%</td>
                <td className="num">
                  <span className={`badge${p.currentStock <= p.minStockAlert ? ' low' : ''}`}>{p.currentStock}</span>
                </td>
                <td className="num">
                  <button className="btn link" onClick={() => setEditing(p)}><Pencil size={14} />{t('edit')}</button>
                  <button className="btn link danger" onClick={() => remove(p)}><Trash2 size={14} />{t('delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length === 0 && !error && <div className="empty">{t('items.empty')}</div>}
      </div>

      <div className="pager">
        <span>{data.total} · {page}/{pages}</span>
        <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} />{t('prev')}</button>
        <button className="btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('next')}<ChevronRight size={16} /></button>
      </div>

      {importing && <ImportItems onClose={() => setImporting(false)} onDone={() => { setImporting(false); load(); }} />}

      {editing && (
        <ItemForm
          product={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}
