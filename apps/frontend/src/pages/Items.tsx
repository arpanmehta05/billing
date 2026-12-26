import { useCallback, useEffect, useState } from 'react';
import { CATEGORIES, formatINR } from '@bill/shared';
import type { Category, Product, ProductListResult } from '@bill/shared';
import { api } from '../api/client';
import { Pencil, Plus, Trash2, TriangleAlert, Download, ChevronLeft, ChevronRight, FileUp, CalendarClock, FileWarning, ChevronDown, ChevronUp } from 'lucide-react';
import { useT } from '../i18n';
import ItemForm from '../components/ItemForm';
import ImportItems from '../components/ImportItems';
import ExpiryTag from '../components/ExpiryTag';
import Picker from '../components/Picker';

const LIMIT = 25;

export type ItemsFilter = 'expiring' | 'tax';

export default function Items({ initialFilter }: { initialFilter?: ItemsFilter | null }) {
  const { t } = useT();
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [expOnly, setExpOnly] = useState(initialFilter === 'expiring');
  const [taxOnly, setTaxOnly] = useState(initialFilter === 'tax');
  const [category, setCategory] = useState<Category | 'none' | ''>('');
  /** filters and the item list file: rarely needed, so out of the way until asked for */
  const [more, setMore] = useState(!!initialFilter);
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

  /** hiding also clears the filters: a list must never be shortened by something that can't be seen */
  const toggleMore = () => {
    if (more && (category || lowOnly || expOnly || taxOnly)) {
      setCategory(''); setLowOnly(false); setExpOnly(false); setTaxOnly(false); setPage(1);
    }
    setMore(!more);
  };

  const remove = async (p: Product) => {
    if (!confirm(t('items.confirmDelete'))) return;
    await api('product:delete', p.id).catch((e: Error) => setError(e.message));
    load();
  };

  const download = () => api<string>('product:exportCsv').then((csv) => {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `items_${new Date().toLocaleDateString('sv-SE')}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }).catch((e: Error) => setError(e.message));

  const pages = Math.max(1, Math.ceil(data.total / LIMIT));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{t('items.title')}</h1>
          <p>{t('items.subtitle')}</p>
        </div>
      </div>

      <div className="toolbar">
        <button className="btn primary" onClick={() => setEditing('new')}><Plus size={18} strokeWidth={2.5} />{t('items.add')}</button>
        <input className="input" placeholder={t('items.search')} value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <button className="btn link" onClick={toggleMore} aria-expanded={more}>
          {more ? <ChevronUp size={16} /> : <ChevronDown size={16} />}{t(more ? 'items.less' : 'items.more')}
        </button>
      </div>
      {more && (
        <div className="toolbar">
          <Picker<Category | 'none' | ''> className="cat-filter" label={t('f.category')} value={category} columns={2}
            onChange={(c) => { setCategory(c); setPage(1); }}
            options={[{ value: '', label: t('cat.all') }, ...CATEGORIES.map((c) => ({ value: c, label: t(`cat.${c}` as const) })), { value: 'none', label: t('cat.none') }]} />
          <button className={`chip${lowOnly ? ' on' : ''}`} onClick={() => { setLowOnly(!lowOnly); setPage(1); }}>
            <TriangleAlert size={14} />{t('items.lowOnly')}
          </button>
          <button className={`chip${expOnly ? ' on' : ''}`} onClick={() => { setExpOnly(!expOnly); setPage(1); }}>
            <CalendarClock size={14} />{t('exp.filter')}
          </button>
          <button className={`chip${taxOnly ? ' on' : ''}`} onClick={() => { setTaxOnly(!taxOnly); setPage(1); }}>
            <FileWarning size={14} />{t('gst.filter')}
          </button>
          <button className="btn link" onClick={() => setImporting(true)}><FileUp size={16} />{t('imp.button')}</button>
          <button className="btn link" onClick={download}><Download size={16} />{t('items.download')}</button>
        </div>
      )}

      {error && <div className="error">{error}</div>}

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>{t('col.name')}</th><th>{t('f.size')}</th><th className="hide-narrow">{t('f.category')}</th><th>{t('col.hsn')}</th><th>{t('col.unit')}</th>
              <th className="num">{t('col.price')}</th><th className="num">{t('col.gst')}</th>
              <th className="num">{t('col.stock')}</th><th className="num">{t('col.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((p) => (
              <tr key={p.id}>
                <td>{p.name}{p.aliases && <div className="hint">{p.aliases}</div>}<ExpiryTag date={p.expiryDate} always={expOnly} /></td>
                <td>{p.size ?? <span className="muted">—</span>}</td>
                <td className="muted hide-narrow">{p.category ? t(`cat.${p.category}` as const) : '—'}</td>
                <td className={p.hsn?.trim() ? 'muted' : taxOnly ? 'bad-text' : 'muted'}>{p.hsn?.trim() || '—'}</td>
                <td className="muted">{p.unit}</td>
                <td className="num">{formatINR(p.salePricePaise)}</td>
                <td className={`num${taxOnly && p.gstRate === 0 ? ' bad-text' : ''}`}>{p.gstRate}%</td>
                <td className="num">
                  <span className={`badge${p.currentStock <= p.minStockAlert ? ' low' : ''}`}>{p.currentStock}</span>
                </td>
                <td className="num nowrap">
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
