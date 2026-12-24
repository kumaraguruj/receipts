import type { ReactNode } from 'react';
import { openTab } from '../../actions/receipts';
import { countFindings } from '../../domain/issues';
import { useIssues } from '../hub/useIssues';
import { useStore, type TabId } from '../../state/store';

const ICONS: Record<TabId, ReactNode> = {
  receipts: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  'all-receipts': (
    <>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </>
  ),
  dashboard: (
    <>
      <path d="M3 3v18h18" />
      <path d="M7 15l4-4 3 3 5-6" />
    </>
  ),
  requirements: (
    <>
      <path d="M21 8l-9-5-9 5 9 5 9-5z" />
      <path d="M3 8v8l9 5 9-5V8" />
    </>
  ),
  allocations: (
    <>
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 14l2 2 4-4" />
    </>
  ),
  hub: (
    <>
      <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5" />
      <path d="M11 8v3.5M11 14.5h.01" />
    </>
  ),
  export: (
    <>
      <path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8" />
      <path d="M21 4v5h-5M3 20v-5h5" />
    </>
  ),
};

function useTabs(): { id: TabId; label: ReactNode; short: ReactNode }[] {
  const receipts = useStore(s => s.receipts.length);
  const items = useStore(s => s.catalog.length);
  const open = useStore(s => s.allocations.filter(a => a.status === 'Pledged').length);
  const toFix = countFindings(useIssues().open, 'fix');
  return [
    { id: 'receipts', label: 'Receipts Entry', short: 'Entry' },
    { id: 'all-receipts', label: `All Receipts (${receipts})`, short: 'All Rcpts' },
    { id: 'dashboard', label: 'Executive Dashboard', short: 'Dashboard' },
    { id: 'requirements', label: `Requirements (${items})`, short: `Items (${items})` },
    { id: 'allocations', label: `Allocations (${open})`, short: `Allocations (${open})` },
    { id: 'hub', label: `Predictive Hub${toFix ? ` (${toFix})` : ''}`, short: `Hub${toFix ? ` (${toFix})` : ''}` },
    { id: 'export', label: 'Sheet Sync / Export', short: 'Sync' },
  ];
}

export function DesktopNav() {
  const active = useStore(s => s.tab);
  return (
    <div className="hidden md:block bg-black/10 border-t border-white/10">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2 overflow-x-auto no-scrollbar">
        <nav className="flex items-center gap-1.5 min-w-max" aria-label="Main Tabs">
          {useTabs().map(t => (
            <button
              key={t.id}
              type="button"
              data-tab={t.id}
              onClick={() => openTab(t.id)}
              aria-current={t.id === active ? 'page' : undefined}
              className={`nav-tab min-h-[38px] px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                t.id === active ? 'bg-white text-brand-900 shadow-xs' : 'text-slate-200 hover:text-white hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

export function MobileNav() {
  const active = useStore(s => s.tab);
  return (
    <nav
      className="mobile-nav md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-[0_-6px_20px_-12px_rgba(30,27,75,.35)] grid grid-cols-7 pt-1.5 px-1 gap-1"
      aria-label="Mobile Navigation"
    >
      {useTabs().map(t => (
        <button
          key={t.id}
          type="button"
          data-tab={t.id}
          onClick={() => openTab(t.id)}
          aria-current={t.id === active ? 'page' : undefined}
          className={`nav-tab min-h-[42px] flex flex-col items-center justify-center py-1 rounded-lg text-[10px] cursor-pointer ${
            t.id === active ? 'bg-brand-50 text-brand-800 font-bold' : 'text-slate-500 font-medium'
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {ICONS[t.id]}
          </svg>
          <span>{t.short}</span>
        </button>
      ))}
    </nav>
  );
}
