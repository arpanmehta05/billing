import { useState } from 'react';
import { BarChart3, HandCoins, House, Package, Plus, ScrollText, Settings as SettingsIcon, Truck, Warehouse, type LucideIcon } from 'lucide-react';
import Logo from './components/Logo';
import { useT, type Key } from './i18n';
import Billing from './pages/Billing';
import Dashboard from './pages/Dashboard';
import Bills from './pages/Bills';
import Items, { type ItemsFilter } from './pages/Items';
import Purchases from './pages/Purchases';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Suppliers from './pages/Suppliers';
import Udhaar from './pages/Udhaar';
import UpdateChip from './components/UpdateChip';

const NAV = [
  [
    { id: 'home', label: 'nav.home', icon: House },
    { id: 'bills', label: 'nav.bills', icon: ScrollText },
    { id: 'udhaar', label: 'nav.udhaar', icon: HandCoins },
  ],
  [
    { id: 'items', label: 'nav.items', icon: Package },
    { id: 'purchases', label: 'nav.purchases', icon: Truck },
    { id: 'suppliers', label: 'nav.suppliers', icon: Warehouse },
  ],
  [
    { id: 'reports', label: 'nav.reports', icon: BarChart3 },
    { id: 'settings', label: 'nav.settings', icon: SettingsIcon },
  ],
] as const satisfies readonly (readonly { id: string; label: Key; icon: LucideIcon }[])[];
type Page = 'billing' | (typeof NAV)[number][number]['id'];

export default function App() {
  const { t, lang, setLang } = useT();
  const [page, setPage] = useState<Page>('home');
  // a screen can open Items with a filter already on (dashboard: expiring; settings: missing HSN/GST)
  const [itemsFilter, setItemsFilter] = useState<ItemsFilter | null>(null);
  const go = (p: Page, filter?: ItemsFilter) => { setItemsFilter(filter ?? null); setPage(p); };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Logo size={34} /></div>
        {/* the one thing done all day: always here, never mixed up with the list of old bills */}
        <button className={`new-bill${page === 'billing' ? ' active' : ''}`} onClick={() => go('billing')} aria-current={page === 'billing' ? 'page' : undefined}>
          <Plus size={20} strokeWidth={2.6} />{t('nav.billing')}
        </button>
        <nav className="nav">
          {NAV.map((group) => (
            <div key={group[0].id} className="nav-group">
              {group.map(({ id, label, icon: Icon }) => (
                <button key={id} className={`nav-item${page === id ? ' active' : ''}`} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}>
                  <Icon size={20} />
                  <span>{t(label)}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <UpdateChip />
          <div className="lang" role="group" aria-label="Language / भाषा">
            <button className={lang === 'hi' ? 'on' : ''} onClick={() => setLang('hi')}>हिंदी</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
          </div>
        </div>
      </aside>
      <div className="main">
        <main className="content">
          {page === 'home' ? <Dashboard go={go} /> : page === 'billing' ? <Billing /> : page === 'bills' ? <Bills /> : page === 'udhaar' ? <Udhaar /> : page === 'items' ? <Items key={itemsFilter ?? ''} initialFilter={itemsFilter} /> : page === 'purchases' ? <Purchases /> : page === 'suppliers' ? <Suppliers /> : page === 'reports' ? <Reports /> : <Settings go={go} />}
        </main>
      </div>
    </div>
  );
}
