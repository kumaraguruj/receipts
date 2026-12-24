import { downloadJSONBackup } from '../../actions/backup';
import { openTab } from '../../actions/receipts';
import { LOGO_URL } from '../../lib/browser';
import { useStore } from '../../state/store';
import { pullFromSheet } from '../../sync/receiptSync';
import { DesktopNav } from './Navigation';
import { useSheetStatus } from './useSheetStatus';

function openConnectPanel(): void {
  openTab('export');
  setTimeout(() => document.getElementById('sheets-connect-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
}

export function Header() {
  const status = useSheetStatus();
  const waiting = useStore(s => s.receiptOutbox.length);
  const lastError = useStore(s => s.receiptOutbox[0]?.lastError ?? '');
  return (
    <header className="app-header sticky top-0 z-30 bg-brand-900 text-white shadow-md">
      <div className="border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <img id="sangam-logo-header" src={LOGO_URL} alt="Sangam logo" width={48} height={54} className="w-10 h-auto sm:w-12 shrink-0 drop-shadow" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="font-display font-bold text-sm sm:text-xl tracking-tight text-white leading-snug">Sri Ayyappa Swami Seva Sangam</h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-semibold bg-amber-400/20 text-amber-300 border border-amber-400/30 whitespace-nowrap shrink-0">
                  Receipts 2026
                </span>
              </div>
              <p className="hidden sm:block text-[11px] sm:text-xs text-slate-300 mt-0.5 truncate sm:whitespace-normal">
                Workbook Sync &middot; <span className="font-mono text-slate-200">Receipts</span>,{' '}
                <span className="font-mono text-slate-200">Requirements</span>, <span className="font-mono text-slate-200">Dashboard</span> &amp;{' '}
                <span className="font-mono text-slate-200">Careoff</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={openConnectPanel}
              id="header-sheets-status-btn"
              title={waiting > 0 ? `${waiting} change(s) not yet written to Google Sheet${lastError ? ` — last error: ${lastError}` : ''}` : undefined}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-white/10 hover:bg-white/15 text-slate-100 border border-white/15 transition cursor-pointer min-w-0"
            >
              <span id="header-sheets-dot" className={`w-2 h-2 rounded-full ${status.dot} shrink-0`}></span>
              <span id="header-sheets-label" className="truncate max-w-[165px] sm:max-w-none">
                {status.label}
                {waiting > 0 && ` · ${waiting} pending`}
              </span>
            </button>
            {status.live && (
              <span
                id="header-sheets-live-badge"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-2 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 whitespace-nowrap shrink-0"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                <span>Live 5s</span>
              </span>
            )}
            {status.connected && (
              <button
                type="button"
                onClick={() => void pullFromSheet(false)}
                id="header-sheets-pull-btn"
                className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition cursor-pointer whitespace-nowrap shrink-0"
                title="Read latest rows from Receipts 2026 Google Sheet"
              >
                <span>&#8635; Read</span>
              </button>
            )}
            <button
              type="button"
              onClick={downloadJSONBackup}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition cursor-pointer whitespace-nowrap shrink-0"
              title="Download full local backup of your Google Sheet data"
            >
              <span>&#8681; Backup</span>
            </button>
          </div>
        </div>
      </div>
      <DesktopNav />
    </header>
  );
}
