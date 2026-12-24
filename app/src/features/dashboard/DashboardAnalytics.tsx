import { Pager, usePaged } from '../../components/Pager';
import { openTab } from '../../actions/receipts';
import { ModeBadge } from '../../components/ReceiptTable';
import { CAREOFF_CATALOG } from '../../domain/catalog';
import { percentOf, rankCareoffs, type DashboardData } from '../../domain/dashboard';
import { formatINR, toDisplayDate } from '../../domain/format';
import { receiptKey } from '../../domain/receipts';
import { setState, useStore } from '../../state/store';

export function DashboardAnalytics({ data }: { data: DashboardData }) {
  const showAll = useStore(s => s.dashAllCareoffs);
  const { totals } = data;
  const careoffs = rankCareoffs(data.careoffs, showAll);
  const filterKey = useStore(s => JSON.stringify(s.dashFilters));
  const careoffPage = usePaged('dash-careoff', careoffs, `${filterKey}|${showAll}`);
  const dayPage = usePaged('dash-daily', data.days, filterKey);
  const materialPage = usePaged('dash-materials', data.materialLog, filterKey);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:items-start">
      <div className="lg:col-span-4 space-y-4 sm:space-y-6 min-w-0">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs min-w-0">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Collections by Mode</h3>
          <div className="overflow-x-auto max-w-full rounded-xl border border-slate-200">
            <table className="w-full min-w-[320px] text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-2.5 text-right">Rows</th>
                  <th className="py-2.5 px-3 text-right">Total (₹)</th>
                  <th className="py-2.5 px-3 text-right">Share</th>
                </tr>
              </thead>
              <tbody id="dashboard-mode-tbody" className="divide-y divide-slate-200">
                {data.modes.map(m => (
                  <tr key={m.mode}>
                    <td className="py-2 px-3">
                      <ModeBadge mode={m.mode} />
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono text-xs tabular-nums">{m.count}</td>
                    <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatINR(m.total)}</td>
                    <td className="py-2 px-3 text-right font-mono text-xs text-slate-500 tabular-nums">{percentOf(m.total, totals.total)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot id="dashboard-mode-tfoot" className="bg-slate-50 border-t border-slate-200 font-semibold text-slatex-900">
                <tr>
                  <td className="py-2 px-3 text-xs">Total</td>
                  <td className="py-2 px-2.5 text-right font-mono text-xs tabular-nums">{totals.count}</td>
                  <td className="py-2 px-3 text-right tabular-nums">{formatINR(totals.total)}</td>
                  <td className="py-2 px-3 text-right font-mono text-xs tabular-nums">100%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Top Monetary Donors</h3>
            <span className="text-[11px] text-slate-400">Highest single receipts</span>
          </div>
          <div id="dashboard-top-donors" className="space-y-2">
            {data.topDonors.length === 0 && <p className="text-xs text-slate-400 py-3 text-center">No monetary donations in current view.</p>}
            {data.topDonors.map((d, i) => (
              <div key={receiptKey(d)} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <div className="min-w-0">
                  <span className="font-mono font-bold text-slate-400 mr-1">#{i + 1}</span> <span className="font-semibold text-slatex-900">{d.donorName}</span>{' '}
                  {d.careOf && <span className="text-slate-400">({d.careOf})</span>}
                </div>
                <span className="font-display font-bold text-brand-800 tabular-nums shrink-0">{formatINR(d.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Careoff Sheet Performance</h3>
            <p className="text-[11px] text-slate-400">Monetary &amp; material collections mapped by Careoff</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                id="dash-show-all-careoffs"
                checked={showAll}
                onChange={e => setState({ dashAllCareoffs: e.target.checked })}
                className="rounded border-slate-300 text-brand-700 focus:ring-brand-600 cursor-pointer"
              />
              <span>Show all {CAREOFF_CATALOG.length}</span>
            </label>
            <span id="dashboard-careoff-count" className="text-[11px] font-semibold px-2 py-0.5 rounded bg-brand-50 text-brand-700 tabular-nums">
              {data.careoffs.filter(c => c.count > 0).length} active
            </span>
          </div>
        </div>
        <div className="overflow-x-auto max-w-full rounded-xl border border-slate-200 flex-1 max-h-[460px] overflow-y-auto">
          <table className="w-full min-w-[380px] text-left border-collapse text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500 sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3">Careoff Name</th>
                <th className="py-2.5 px-2 text-right">Rcpts</th>
                <th className="py-2.5 px-2 text-right">Items</th>
                <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                <th className="py-2.5 px-3 text-right">Share</th>
              </tr>
            </thead>
            <tbody id="dashboard-careoff-tbody" className="divide-y divide-slate-200">
              {careoffPage.rows.map(c => (
                <tr key={c.name}>
                  <td className="py-2 px-3 font-semibold text-slatex-900">{c.name}</td>
                  <td className="py-2 px-2 text-right font-mono text-xs tabular-nums">{c.count}</td>
                  <td className="py-2 px-2 text-right font-mono text-xs text-amber-800 tabular-nums">{c.items}</td>
                  <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatINR(c.total)}</td>
                  <td className="py-2 px-3 text-right font-mono text-xs text-slate-500 tabular-nums">{percentOf(c.total, totals.total)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager paged={careoffPage} />
      </div>
      <div className="lg:col-span-3 space-y-4 sm:space-y-6 min-w-0">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Date-Wise Collections</h3>
            <span id="dashboard-days-count" className="text-[11px] font-mono text-slate-400">
              {data.days.length} days
            </span>
          </div>
          <div id="dashboard-daily-list" className="space-y-2">
            {dayPage.rows.map(d => (
              <div key={d.date} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <div>
                  <span className="font-mono font-semibold text-slatex-900">{toDisplayDate(d.date)}</span>{' '}
                  <span className="text-slate-400 ml-1">({d.count})</span>
                </div>
                <span className="font-bold text-brand-800 tabular-nums">{formatINR(d.total)}</span>
              </div>
            ))}
          </div>
          <Pager paged={dayPage} />
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Received Materials Log</h3>
            <button type="button" onClick={() => openTab('requirements')} className="text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer">
              Full Catalog &rarr;
            </button>
          </div>
          <div id="dashboard-materials-received" className="space-y-2">
            {data.materialLog.length === 0 && <p className="text-xs text-slate-400 py-3 text-center">No materials logged yet.</p>}
            {materialPage.rows.map((m, i) => (
              <div key={i} className="p-2 rounded-lg bg-amber-50/60 border border-amber-200/70 text-xs">
                <p className="font-semibold text-amber-950">{m.item}</p>
                <p className="text-[11px] text-amber-800/80 mt-0.5">
                  {m.donor} &middot; {toDisplayDate(m.date)}
                </p>
              </div>
            ))}
          </div>
          <Pager paged={materialPage} />
        </div>
      </div>
    </div>
  );
}
