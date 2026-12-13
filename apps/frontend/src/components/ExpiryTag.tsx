import { daysLeft, expiryState, formatShopDate } from '@bill/shared';
import { CalendarClock } from 'lucide-react';
import { useT } from '../i18n';

/** "Expired 3 Dec 2026" (red) or "Expires in 12 days" (amber); nothing for far-off or no expiry unless `always` */
export default function ExpiryTag({ date, always }: { date: string | null | undefined; always?: boolean }) {
  const { t } = useT();
  if (!date) return null;
  const state = expiryState(date);
  if (!state && !always) return null;
  const d = daysLeft(date);
  const text = state === 'expired' ? `${t('exp.expired')} ${formatShopDate(date)}`
    : state === 'soon' ? (d === 0 ? t('exp.today') : `${t('exp.inDays').replace('{n}', String(d))}`)
    : `${t('exp.on')} ${formatShopDate(date)}`;
  return (
    <span className={`exp-tag${state ? ` ${state}` : ''}`} title={formatShopDate(date)}>
      <CalendarClock size={12} />{text}
    </span>
  );
}
