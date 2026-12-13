import { useCallback, useEffect, useState } from 'react';
import { formatShopDate } from '@bill/shared';
import type { AppInfo, BackupCheck, BackupFile, BackupStatus } from '@bill/shared';
import { Check, DatabaseBackup, FolderOpen, FolderSync, HardDriveDownload, History, RotateCcw, X } from 'lucide-react';
import { api } from '../api/client';
import { useAppInfo } from './UpdateChip';
import { useT } from '../i18n';

const when = (iso: string) => {
  const d = new Date(iso);
  return `${formatShopDate(d.toLocaleDateString('sv-SE'))}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
};
const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

type Pending = BackupCheck & { which: { name: string } | { picked: true } };

/** Settings → Backups: automatic copies, a second copy folder, save a copy anywhere, restore */
export default function BackupSection() {
  const { t } = useT();
  const [st, setSt] = useState<BackupStatus | null>(null);
  const [all, setAll] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [info, setInfo] = useAppInfo();
  const [checking, setChecking] = useState(false);
  const checkUpdate = async () => {
    setChecking(true);
    try { setInfo(await api<AppInfo>('app:checkUpdate')); } catch { /* shown via info.error */ } finally { setChecking(false); }
  };

  const load = useCallback(() => { api<BackupStatus>('backup:status').then(setSt).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(''); setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const now = () => run(async () => { setSt(await api<BackupStatus>('backup:now')); setMsg(t('bak.done')); });
  const exportCopy = () => run(async () => {
    const r = await api<{ path: string } | null>('backup:export');
    if (r) setMsg(`${t('bak.saved')}: ${r.path}`);
  });
  const chooseFolder = () => run(async () => { setSt(await api<BackupStatus>('backup:chooseFolder')); });
  const clearFolder = () => run(async () => { setSt(await api<BackupStatus>('backup:clearFolder')); });
  const askRestore = (f: BackupFile) => run(async () => setPending({ ...(await api<BackupCheck>('backup:check', f.name)), which: { name: f.name } }));
  const pickFile = () => run(async () => {
    const r = await api<BackupCheck | null>('backup:pickFile');
    if (r) setPending({ ...r, which: { picked: true } });
  });
  const restore = async () => {
    if (!pending) return;
    setRestoring(true); setError('');
    try { await api('backup:restore', pending.which); } catch (e) { setError((e as Error).message); setRestoring(false); setPending(null); }
    // on success the app restarts by itself
  };

  if (!st) return error ? <div className="error">{error}</div> : null;
  const files = all ? st.files : st.files.slice(0, 6);

  return (
    <div className="card settings backup-card">
      <section className="sec">
        <div className="sec-info">
          <h3>{t('bak.title')}</h3>
          <p>{t('bak.desc')}</p>
        </div>
        <div className="sec-body bak">
          <div className={`bak-status${st.lastAt ? '' : ' none'}`}>
            {st.lastAt ? <Check size={18} /> : <History size={18} />}
            <div>
              <b>{st.lastAt ? `${t('bak.last')}: ${when(st.lastAt)}` : t('bak.never')}</b>
              <small>{t('bak.where').replace('{n}', String(st.files.length))} <button type="button" className="btn link" onClick={() => api('backup:openFolder')}><FolderOpen size={14} />{t('bak.openFolder')}</button></small>
            </div>
          </div>

          <div className="bak-actions">
            <button type="button" className="btn primary" disabled={busy} onClick={now}><DatabaseBackup size={16} />{t('bak.now')}</button>
            <button type="button" className="btn" disabled={busy} onClick={exportCopy}><HardDriveDownload size={16} />{t('bak.export')}</button>
          </div>
          {msg && <div className="ok-text bak-msg"><Check size={15} /> {msg}</div>}
          {error && <div className="error">{error}</div>}

          <div className="field">
            <label>{t('bak.folder')}</label>
            <div className="bak-folder">
              <span className={st.folder ? 'mono' : 'muted'}>{st.folder ?? t('bak.noFolder')}</span>
              <button type="button" className="btn" disabled={busy} onClick={chooseFolder}><FolderSync size={16} />{st.folder ? t('bak.change') : t('bak.choose')}</button>
              {st.folder && <button type="button" className="btn icon" disabled={busy} onClick={clearFolder} title={t('bak.remove')} aria-label={t('bak.remove')}><X size={16} /></button>}
            </div>
            <div className={`hint${st.lastCopyError ? ' bad' : ''}`}>{st.lastCopyError ? `${t('bak.copyFailed')}: ${st.lastCopyError}` : t('bak.folderHint')}</div>
          </div>

          <div className="field">
            <label>{t('bak.restoreTitle')}</label>
            <table className="bak-list">
              <tbody>
                {files.map((f) => (
                  <tr key={f.name}>
                    <td>{when(f.savedAt)}</td>
                    <td><span className={`badge bak-${f.kind}`}>{t(`bak.kind.${f.kind}` as const)}</span></td>
                    <td className="muted num">{size(f.bytes)}</td>
                    <td className="num"><button type="button" className="btn link" disabled={busy} onClick={() => askRestore(f)}><RotateCcw size={14} />{t('bak.restore')}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="bak-more">
              {st.files.length > 6 && <button type="button" className="btn link" onClick={() => setAll(!all)}>{all ? t('bak.fewer') : t('bak.all').replace('{n}', String(st.files.length))}</button>}
              <button type="button" className="btn link" disabled={busy} onClick={pickFile}><FolderOpen size={14} />{t('bak.fromFile')}</button>
            </div>
          </div>
        </div>
      </section>

      {info && (
        <section className="sec">
          <div className="sec-info">
            <h3>{t('upd.title')}</h3>
            <p>{t('upd.desc')}</p>
          </div>
          <div className="sec-body upd">
            <div><b>BillSarthi {info.version}</b>
              <small className={info.update === 'error' ? 'bad-text' : 'muted'}>
                {t(`upd.state.${info.update}` as const).replace('{v}', info.newVersion ?? '').replace('{p}', String(info.percent ?? 0))}
                {info.update === 'error' && info.error ? `: ${info.error}` : ''}
              </small>
            </div>
            {info.update === 'ready'
              ? <button type="button" className="btn primary" onClick={() => api('app:installUpdate')}>{t('upd.restart')}</button>
              : info.update !== 'off' && <button type="button" className="btn" disabled={checking || info.update === 'downloading'} onClick={checkUpdate}>{checking ? t('upd.checking') : t('upd.check')}</button>}
          </div>
        </section>
      )}

      {pending && (
        <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && !restoring && setPending(null)}>
          <div className="modal restore-modal" role="alertdialog" aria-labelledby="restore-h">
            <h2 id="restore-h">{t('bak.confirmTitle')}</h2>
            <div className="restore-body">
              <div className="restore-file">
                <b>{pending.name}</b>
                <span>{t('bak.contains').replace('{b}', String(pending.bills)).replace('{p}', String(pending.products))}
                  {pending.lastBill ? ` · ${t('bak.lastBill')} ${formatShopDate(pending.lastBill)}` : ''}</span>
              </div>
              <p className="bad-text">{t('bak.warn')}</p>
              <p>{t('bak.undo')}</p>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn" disabled={restoring} onClick={() => setPending(null)}>{t('cancel')}</button>
              <button type="button" className="btn danger-solid" disabled={restoring} onClick={restore}><RotateCcw size={16} />{restoring ? t('bak.restarting') : t('bak.confirm')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
