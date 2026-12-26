import { useEffect, useState } from 'react';
import type { AppInfo } from '@bill/shared';
import { Download, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { useT } from '../i18n';

/** app version + update state, refreshed every second while an update is checked or downloaded, else every 10 seconds
 *  (cheap: reads a value in the main process) */
export function useAppInfo(): [AppInfo | null, (i: AppInfo) => void] {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const busy = info?.update === 'checking' || info?.update === 'downloading';
  useEffect(() => {
    if (!window.api) return;
    const load = () => api<AppInfo>('app:info').then(setInfo).catch(() => {});
    load();
    const h = setInterval(load, busy ? 1000 : 10_000);
    return () => clearInterval(h);
  }, [busy]);
  return [info, setInfo];
}

/** side menu: shows up only while an update downloads or is ready; never blocks billing */
export default function UpdateChip() {
  const { t } = useT();
  const [info] = useAppInfo();
  if (!info) return null;
  if (info.update === 'downloading')
    return <span className="update-chip muted" title={t('upd.downloadingHint')}><Download size={14} />{t('upd.downloading')} {info.percent ?? 0}%</span>;
  if (info.update !== 'ready') return null;
  return (
    <span className="update-chip ready" title={t('upd.readyHint')}>
      <Download size={14} />{t('upd.ready').replace('{v}', info.newVersion ?? '')}
      <button className="btn small" onClick={() => api('app:installUpdate')}><RefreshCw size={13} />{t('upd.restart')}</button>
    </span>
  );
}
