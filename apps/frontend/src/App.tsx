import { useState } from 'react';
import { BarChart3, HandCoins, LayoutDashboard, Package, ReceiptText, ScrollText, Settings as SettingsIcon, Truck, type LucideIcon } from 'lucide-react';
import Logo from './components/Logo';
import { useT, type Key } from './i18n';
import Billing from './pages/Billing';
import Dashboard from './pages/Dashboard';
import Bills from './pages/Bills';
import Items, { type ItemsFilter } from './pages/Items';
import Purchases from './pages/Purchases';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Udhaar from './pages/Udhaar';
import UpdateChip, { useAppInfo } from './components/UpdateChip';

const NAV = [
  { id: 'home', label: 'nav.home', icon: LayoutDashboard },
  { id: 'billing', label: 'nav.billing', icon: ReceiptText },
  { id: 'bills', label: 'nav.bills', icon: ScrollText },
  { id: 'udhaar', label: 'nav.udhaar', icon: HandCoins },
  { id: 'items', label: 'nav.items', icon: Package },
  { id: 'purchases', label: 'nav.purchases', icon: Truck },
  { id: 'reports', label: 'nav.reports', icon: BarChart3 },
  { id: 'settings', label: 'nav.settings', icon: SettingsIcon },
] as const satisfies readonly { id: string; label: Key; icon: LucideIcon }[];
type Page = (typeof NAV)[number]['id'];

export default function App() {
  const { t, lang, setLang } = useT();
  const [page, setPage] = useState<Page>('home');
  // a screen can open Items with a filter already on (dashboard: expiring; settings: missing HSN/GST)
  const [itemsFilter, setItemsFilter] = useState<ItemsFilter | null>(null);
  const go = (p: Page, filter?: ItemsFilter) => { setItemsFilter(filter ?? null); setPage(p); };
  const current = NAV.find((n) => n.id === page)!;
  const [info] = useAppInfo();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Logo size={36} compact /></div>
        <nav className="nav">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item${page === id ? ' active' : ''}`} onClick={() => go(id)}
              title={t(label)} aria-current={page === id ? 'page' : undefined}>
              <Icon size={20} strokeWidth={page === id ? 2.4 : 2} />
              <span>{t(label)}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot" title={t('nav.offlineHint')}>
          <span className="dot" />{t('nav.offline')}
          {info && <small>v{info.version}</small>}
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="topbar-title"><current.icon size={18} />{t(current.label)}</div>
          <div className="topbar-right">
            <UpdateChip />
            <Logo size={0} />
            <div className="seg small">
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
              <button className={lang === 'hi' ? 'on' : ''} onClick={() => setLang('hi')}>हिं</button>
            </div>
          </div>
        </header>
        <main className="content">
          {page === 'home' ? <Dashboard go={go} /> : page === 'billing' ? <Billing /> : page === 'bills' ? <Bills /> : page === 'udhaar' ? <Udhaar /> : page === 'items' ? <Items key={itemsFilter ?? ''} initialFilter={itemsFilter} /> : page === 'purchases' ? <Purchases /> : page === 'reports' ? <Reports /> : <Settings go={go} />}
        </main>
      </div>
    </div>
  );
}
