import { useState, type ChangeEvent } from 'react';
import { downloadExcelBackup, downloadJSONBackup, loadSnapshots, restoreBackupFile, restoreSnapshot, saveSnapshot } from '../../actions/backup';
import { formatINR } from '../../domain/format';
import { useStore } from '../../state/store';

export function BackupPanel() {
  const lastBackupAt = useStore(s => s.lastBackupAt);
  const [snapshots, setSnapshots] = useState(loadSnapshots);

  function restoreFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void restoreBackupFile(file);
    e.target.value = ''; // so the same file can be picked again
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-bold text-base sm:text-lg text-slatex-900">Local Google Sheet Backup &amp; Restore</h2>
            <span id="last-local-backup-badge" className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              {lastBackupAt ? `Last backup: ${lastBackupAt}` : 'No file backup yet'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Save an offline backup file (<code className="font-mono font-semibold text-slate-700">.json</code> or Excel-ready{' '}
            <code className="font-mono font-semibold text-slate-700">.xls</code>) of your entire <code className="font-mono">Receipts 2026</code> sheet locally,
            or restore from a saved backup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSnapshots(saveSnapshot())}
            className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slatex-900 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap"
          >
            + Save Browser Snapshot
          </button>
          <button
            type="button"
            onClick={downloadExcelBackup}
            className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer whitespace-nowrap"
          >
            Download Excel (.xls)
          </button>
          <button
            type="button"
            onClick={downloadJSONBackup}
            className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-lg bg-brand-800 hover:bg-brand-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition cursor-pointer whitespace-nowrap"
          >
            Download Full Backup (.json)
          </button>
          <label className="flex-1 sm:flex-initial inline-flex items-center justify-center min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap">
            <span>Restore Backup File</span>
            <input type="file" id="restore-backup-file-input" accept=".json,application/json" onChange={restoreFile} className="hidden" />
          </label>
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Saved Local Browser Snapshots (Up to 10)</span>
          <span id="local-snapshots-count" className="text-[11px] font-mono text-slate-400">
            {snapshots.length} snapshots
          </span>
        </div>
        <div id="local-snapshots-list" className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/50 overflow-hidden">
          {snapshots.length === 0 && (
            <div className="p-4 text-xs text-slate-400 text-center">No browser snapshots saved yet. Click "+ Save Browser Snapshot" above.</div>
          )}
          {snapshots.map(s => (
            <div key={s.id} className="p-3 flex items-center justify-between gap-2 text-xs bg-white">
              <div>
                <span className="font-semibold text-slatex-900">{s.createdAt}</span>
                <span className="text-slate-500 ml-2">
                  {s.count} rows &middot; {formatINR(s.totalAmt)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => restoreSnapshot(s)}
                className="px-2.5 py-1 rounded bg-brand-50 hover:bg-brand-100 text-brand-800 border border-brand-200 font-semibold cursor-pointer"
              >
                Restore
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
