import { useState } from 'react';
import { DiagnosticBox } from '../../components/DiagnosticBox';
import type { SheetConfig } from '../../domain/types';
import { DEFAULT_CONFIG, setState, useStore } from '../../state/store';
import { connectReadOnly, disconnectSheet, extractSpreadsheetId, signInToSheet } from '../../sync';
import { useSheetStatus } from '../shell/useSheetStatus';

export function ConnectPanel() {
  const config = useStore(s => s.config);
  const signedIn = useStore(s => s.token !== null);
  const diagnostic = useStore(s => s.diagnostic);
  const status = useSheetStatus();
  const [sheet, setSheet] = useState(config.spreadsheetId);
  const [tab, setTab] = useState(config.sheetName);
  const [clientId, setClientId] = useState(config.clientId);
  const [autoSync, setAutoSync] = useState(config.autoSync);

  const form = (): SheetConfig => ({
    ...config,
    spreadsheetId: extractSpreadsheetId(sheet),
    sheetName: tab.trim() || DEFAULT_CONFIG.sheetName,
    clientId: clientId.trim(),
    autoSync,
  });

  function signIn() {
    const problem = signInToSheet(form());
    if (problem) setState({ diagnostic: { message: problem, type: 'error' } });
  }

  function disconnect() {
    disconnectSheet();
    setSheet(DEFAULT_CONFIG.spreadsheetId);
    setTab(DEFAULT_CONFIG.sheetName);
    setClientId(DEFAULT_CONFIG.clientId);
    setAutoSync(DEFAULT_CONFIG.autoSync);
  }

  const message =
    diagnostic ??
    (status.connected
      ? { message: `Connected (${signedIn ? 'Read & write' : 'Read-only (shared link)'}) to tab "${config.sheetName}".`, type: 'success' as const }
      : null);

  return (
    <div id="sheets-connect-panel" className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4 min-w-0 scroll-mt-24">
      <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-200">
        <h2 className="font-display font-bold text-base sm:text-lg text-slatex-900">Connect Receipts 2026 Google Sheet</h2>
        <span id="sync-tab-status-pill" className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${status.pillClass}`}>
          {status.pill}
        </span>
      </div>
      <div className="space-y-3 text-xs">
        <div>
          <label htmlFor="gs-spreadsheet-input" className="block font-semibold text-slate-700 mb-1">
            Google Sheet URL or Spreadsheet ID
          </label>
          <input
            type="text"
            id="gs-spreadsheet-input"
            value={sheet}
            onChange={e => setSheet(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/.../edit"
            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-brand-700"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="gs-tab-name-input" className="block font-semibold text-slate-700 mb-1">
              Sheet Tab Name
            </label>
            <input
              type="text"
              id="gs-tab-name-input"
              value={tab}
              onChange={e => setTab(e.target.value)}
              placeholder="Receipts"
              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-brand-700"
            />
          </div>
          <div>
            <label htmlFor="gs-client-id-input" className="block font-semibold text-slate-700 mb-1">
              Google OAuth Client ID
            </label>
            <input
              type="text"
              id="gs-client-id-input"
              value={clientId}
              onChange={e => setClientId(e.target.value)}
              placeholder="123456789-xxxx.apps.googleusercontent.com"
              className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-mono text-slatex-900 focus:outline-none focus:border-brand-700"
            />
          </div>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            id="gs-auto-sync-checkbox"
            checked={autoSync}
            onChange={e => setAutoSync(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600 cursor-pointer"
          />
          <span className="font-medium text-slate-700">Auto-refresh from the sheet every 5 seconds</span>
        </label>
        {message && <DiagnosticBox id="gs-connect-diagnostic" {...message} />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={disconnect}
          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
        >
          Disconnect
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void connectReadOnly(form())}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            title="Read-only. Needs the sheet shared as Anyone with the link can view."
          >
            Read-only (shared link)
          </button>
          <button
            type="button"
            onClick={signIn}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            Sign in with Google &amp; Sync
          </button>
        </div>
      </div>
    </div>
  );
}
