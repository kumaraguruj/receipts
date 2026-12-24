import { Pager, usePaged } from '../../components/Pager';
import { openTab } from '../../actions/receipts';
import { careoffPivotTSV, percentOf, rankCareoffs, type DashboardData } from '../../domain/dashboard';
import { formatINR } from '../../domain/format';
import type { Receipt } from '../../domain/types';
import { copyText } from '../../lib/browser';
import { useStore } from '../../state/store';
import { copyFormulas } from './copyFormulas';

/** Items worth a progress bar: anything received so far, plus the big quantities. */
const LARGE_QTY = 25;
const MAX_METERS = 12;

export function DashboardPivot({ data, list }: { data: DashboardData; list: readonly Receipt[] }) {
  const showAll = useStore(s => s.dashAllCareoffs);
  const { totals } = data;
  const careoffs = rankCareoffs(data.careoffs, showAll);
  const filterKey = useStore(s => JSON.stringify(s.dashFilters));
  const paged = usePaged('dash-pivot', careoffs, `${filterKey}|${showAll}`);
  const count = data.progress.length;
  const tracked = data.progress.filter(p => p.received > 0 || p.required >= LARGE_QTY).slice(0, MAX_METERS);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:items-start">
      <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Google Sheets Pivot Matrix &mdash; Careoff &times; Mode</h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">SUMIFS Matrix</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Cross-tabulation of Cash, Online, Cheque &amp; In-Kind Materials by Careoff</p>
          </div>
          <button
            type="button"
            onClick={() => void copyText(careoffPivotTSV(list), 'Careoff Pivot Table (TSV) copied!')}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            Copy Pivot Table (TSV)
          </button>
        </div>
        <div className="overflow-x-auto max-w-full rounded-xl border border-slate-200 max-h-[420px] overflow-y-auto">
          <table className="w-full min-w-[560px] text-left border-collapse text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500 sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3">Careoff</th>
                <th className="py-2.5 px-2.5 text-right text-emerald-700">Cash (₹)</th>
                <th className="py-2.5 px-2.5 text-right text-blue-700">Online (₹)</th>
                <th className="py-2.5 px-2.5 text-right text-purple-700">Cheque (₹)</th>
                <th className="py-2.5 px-2.5 text-right text-amber-800">Materials</th>
                <th className="py-2.5 px-2.5 text-right">Receipts</th>
                <th className="py-2.5 px-3 text-right font-bold text-slatex-900">Total (₹)</th>
              </tr>
            </thead>
            <tbody id="dashboard-pivot-tbody" className="divide-y divide-slate-200">
              {paged.rows.map(c => (
                <tr key={c.name}>
                  <td className="py-2 px-3 font-semibold text-slatex-900">{c.name}</td>
                  <td className="py-2 px-2.5 text-right font-mono text-xs text-emerald-700 tabular-nums">{c.cash ? formatINR(c.cash) : '—'}</td>
                  <td className="py-2 px-2.5 text-right font-mono text-xs text-blue-700 tabular-nums">{c.online ? formatINR(c.online) : '—'}</td>
                  <td className="py-2 px-2.5 text-right font-mono text-xs text-purple-700 tabular-nums">{c.cheque ? formatINR(c.cheque) : '—'}</td>
                  <td className="py-2 px-2.5 text-right font-mono text-xs text-amber-800 tabular-nums">{c.items || '—'}</td>
                  <td className="py-2 px-2.5 text-right font-mono text-xs tabular-nums">{c.count}</td>
                  <td className="py-2 px-3 text-right font-bold tabular-nums">{formatINR(c.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot id="dashboard-pivot-tfoot" className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slatex-900 sticky bottom-0">
              <tr>
                <td className="py-2.5 px-3 text-xs">Grand Total</td>
                <td className="py-2.5 px-2.5 text-right font-mono text-xs text-emerald-700 tabular-nums">{formatINR(totals.cash)}</td>
                <td className="py-2.5 px-2.5 text-right font-mono text-xs text-blue-700 tabular-nums">{formatINR(totals.online)}</td>
                <td className="py-2.5 px-2.5 text-right font-mono text-xs text-purple-700 tabular-nums">{formatINR(totals.cheque)}</td>
                <td className="py-2.5 px-2.5 text-right font-mono text-xs text-amber-800 tabular-nums">{totals.items}</td>
                <td className="py-2.5 px-2.5 text-right font-mono text-xs tabular-nums">{totals.count}</td>
                <td className="py-2.5 px-3 text-right font-bold tabular-nums">{formatINR(totals.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <Pager paged={paged} />
      </div>
      <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-3 min-w-0">
        <div>
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Item Fulfillment Tracker</h3>
              <p className="text-[11px] text-slate-400">
                Active &amp; priority items from <code className="font-mono">Requirements</code>
              </p>
            </div>
            <button type="button" onClick={() => openTab('requirements')} className="text-xs font-semibold text-brand-700 hover:underline cursor-pointer">
              All {count} &rarr;
            </button>
          </div>
          <div id="dashboard-req-meters" className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1 pt-1">
            {tracked.map(item => {
              const pct = item.required > 0 ? Math.min(100, percentOf(item.received, item.required)) : 0;
              return (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slatex-900 truncate">{item.en}</span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                      {item.received}/{item.required} {item.unit}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div style={{ width: `${pct}%` }} className={`h-full ${pct >= 100 ? 'bg-emerald-500' : 'bg-amber-500'} rounded-full`} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Synced with <code className="font-mono">Receipts!K2:K</code>
          </span>
          <button type="button" onClick={copyFormulas} className="font-semibold text-emerald-700 hover:underline cursor-pointer">
            Get Sheet Formulas &rarr;
          </button>
        </div>
      </div>
    </div>
  );
}
