import { useCallback, useEffect, useState } from 'react';
import type { ShopSettings } from '@bill/shared';
import { BarChart3, ClipboardList, HandCoins, House, Package, Plus, ScrollText, Settings as SettingsIcon, Truck, type LucideIcon } from 'lucide-react';
import Logo from './components/Logo';
import { useT, type Key } from './i18n';
import Billing from './pages/Billing';
import Dashboard from './pages/Dashboard';
import Bills from './pages/Bills';
import Items, { type ItemsFilter } from './pages/Items';
import Orders from './pages/Orders';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Suppliers from './pages/Suppliers';
import Udhaar from './pages/Udhaar';
import Welcome, { TourOffer } from './components/Welcome';
import Tour from './tour/Tour';
import Practice, { PracticeCard } from './tour/Practice';
import { demoApi } from './tour/demo';
import type { TourPage } from './tour/steps';
import { api, setDemo } from './api/client';
import UpdateChip from './components/UpdateChip';

const NAV = [
  [
    { id: 'home', label: 'nav.home', icon: House },
    { id: 'bills', label: 'nav.bills', icon: ScrollText },
    { id: 'udhaar', label: 'nav.udhaar', icon: HandCoins },
  ],
  [
    { id: 'items', label: 'nav.items', icon: Package },
    { id: 'purchases', label: 'nav.purchases', icon: ClipboardList },
    { id: 'suppliers', label: 'nav.suppliers', icon: Truck },
  ],
  [
    { id: 'reports', label: 'nav.reports', icon: BarChart3 },
    { id: 'settings', label: 'nav.settings', icon: SettingsIcon },
  ],
] as const satisfies readonly (readonly { id: string; label: Key; icon: LucideIcon }[])[];
type Page = 'billing' | (typeof NAV)[number][number]['id'];

/** things shown once on this computer */
const seen = (k: 'setup' | 'tour') => { try { return localStorage.getItem(k) === 'done'; } catch { return true; } };
const markSeen = (k: 'setup' | 'tour') => { try { localStorage.setItem(k, 'done'); } catch { /* private mode: ignore */ } };

export default function App() {
  const { t, lang, setLang } = useT();
  const [page, setPage] = useState<Page>('home');
  // a screen can open Items with a filter already on (dashboard: expiring; settings: missing HSN/GST)
  const [itemsFilter, setItemsFilter] = useState<ItemsFilter | null>(null);
  const go = (p: Page, filter?: ItemsFilter) => { setItemsFilter(filter ?? null); setPage(p); };
  /** new value = the page is drawn afresh (after setup, and by the tour) */
  const [mount, setMount] = useState('');
  const [first, setFirst] = useState<'setup' | 'offer' | null>(null);
  const [practice, setPractice] = useState<'try' | 'on' | 'done' | null>(null);
  /** nothing real in this shop yet: after practice they get an empty, new app */
  const [empty, setEmpty] = useState(false);
  const [tour, setTour] = useState<{ only?: TourPage } | null>(null);

  useEffect(() => {
    api<boolean>('settings:isFresh').then((fresh) => {
      setEmpty(fresh);
      if (fresh && !seen('setup')) setFirst('setup');
      else if (!seen('tour')) setFirst('offer');
    }).catch(() => {}); // never in the way of billing
  }, []);
  const startTour = async (only?: TourPage) => {
    setFirst(null);
    try {
      setDemo(demoApi(await api<ShopSettings>('settings:get')));
      setTour({ only });
    } catch { /* the page itself shows what is wrong */ }
  };
  const showTourPage = useCallback((p: TourPage, m: string) => { setItemsFilter(null); setPage(p); setMount(m); }, []);
  const startPractice = async () => {
    setFirst(null);
    try {
      await api('app:practice', true);
      markSeen('tour');
      setPractice('on'); setPage('home'); setMount(`practice${Date.now()}`);
    } catch { setPractice(null); }
  };
  const endPractice = useCallback(async () => {
    await api('app:practice', false).catch(() => {});
    setPractice('done'); setPage('home'); setMount(`after${Date.now()}`); // real data again
  }, []);
  const endTour = useCallback((finished: boolean) => {
    markSeen('tour');
    if (finished && !tour?.only) setPractice('try');
    setDemo(null);
    setTour(null);
    setPage(tour?.only ? 'settings' : 'home');
    setMount(`after${Date.now()}`); // real data again
  }, [tour]);
  const setupDone = (next: 'tour' | 'practice' | null) => {
    markSeen('setup');
    setMount('setup');
    if (next === 'tour') startTour();
    else if (next === 'practice') startPractice();
    else { markSeen('tour'); setFirst(null); }
  };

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
        <main className="content" key={mount}>
          {page === 'home' ? <Dashboard go={go} /> : page === 'billing' ? <Billing /> : page === 'bills' ? <Bills /> : page === 'udhaar' ? <Udhaar /> : page === 'items' ? <Items key={itemsFilter ?? ''} initialFilter={itemsFilter} /> : page === 'purchases' ? <Orders /> : page === 'suppliers' ? <Suppliers /> : page === 'reports' ? <Reports /> : <Settings go={go} startTour={startTour} startPractice={startPractice} />}
        </main>
      </div>
      {first === 'setup' && <Welcome onDone={setupDone} onSkip={() => { markSeen('setup'); setFirst(seen('tour') ? null : 'offer'); }} />}
      {first === 'offer' && <TourOffer onStart={() => startTour()} onPractice={startPractice} onLater={() => { markSeen('tour'); setFirst(null); }} />}
      {practice === 'on' && <Practice fresh={empty} onEnd={endPractice} />}
      {(practice === 'try' || practice === 'done') && <PracticeCard kind={practice} fresh={empty} onStart={startPractice} onClose={() => setPractice(null)} />}
      {tour && <Tour only={tour.only} show={showTourPage} onClose={endTour} />}
    </div>
  );
}
