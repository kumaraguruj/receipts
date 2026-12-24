import { useMemo } from 'react';
import { Pager, usePaged } from '../../components/Pager';
import { logDonation } from '../../actions/receipts';
import { computeCoverage } from '../../domain/allocations';
import { matchesItemQuery } from '../../domain/requirements';
import type { RequirementStatus } from '../../domain/types';
import { setState, useStore } from '../../state/store';

const STATUS_TONES: Record<RequirementStatus, string> = {
  FULFILLED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIAL: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDING: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function RequirementsView() {
  const catalog = useStore(s => s.catalog);
  const receipts = useStore(s => s.receipts);
  const allocations = useStore(s => s.allocations);
  const search = useStore(s => s.reqSearch);
  const status = useStore(s => s.reqStatus);
  const progress = useMemo(() => computeCoverage(catalog, receipts, allocations), [catalog, receipts, allocations]);
  const shown = progress.filter(p => (status === 'ALL' || p.status === status) && matchesItemQuery(p, search));
  const paged = usePaged('requirements', shown, `${status}|${search.trim().toLowerCase()}`);
  const count = catalog.length;
  return (
    <div id="view-requirements" className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden min-w-0">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-base sm:text-lg text-slatex-900">
                Annadhanam Grocery, Vegetables, Fruits &amp; Pooja Requirements ({count} Items)
              </h2>
              <span
                id="req-summary-pill"
                className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 tabular-nums"
              >
                {progress.filter(p => p.status === 'FULFILLED').length} / {count} Fulfilled
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete 18/12 Grocery &amp; Provisions (102 items) + Vegetables, Fruits &amp; Leaves (64 items) + Pooja Catalog &middot; Matched with{' '}
              <code className="font-mono">Receipts</code>
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="search"
              id="req-search"
              value={search}
              onChange={e => setState({ reqSearch: e.target.value })}
              aria-label="Search items"
              placeholder="Search English or Tamil item..."
              className="w-full sm:w-56 min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm focus:outline-none focus:bg-white focus:border-brand-700"
            />
            <select
              id="req-status-filter"
              value={status}
              onChange={e => setState({ reqStatus: e.target.value as typeof status })}
              aria-label="Status"
              className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-700 focus:outline-none focus:bg-white focus:border-brand-700"
            >
              <option value="ALL">All Items</option>
              <option value="PENDING">Pending Only</option>
              <option value="PARTIAL">In Progress</option>
              <option value="FULFILLED">Fulfilled</option>
            </select>
          </div>
        </div>
        <div className="rt-wrap overflow-x-auto max-w-full max-h-[680px] overflow-y-auto">
          <table className="rt rt-dense w-full min-w-[680px] text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Item (English &amp; Tamil)</th>
                <th className="py-3 px-4 text-right">Required</th>
                <th className="py-3 px-4 text-right">Received</th>
                <th className="py-3 px-4 text-right">Pending</th>
                <th className="py-3 px-4">Unit</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Quick Donate</th>
              </tr>
            </thead>
            <tbody id="requirements-table-body" className="divide-y divide-slate-200 text-xs sm:text-sm">
              {paged.rows.map(item => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-400 tabular-nums">{item.id}</td>
                  <td data-label="Item (English &amp; Tamil)" className="rt-full py-2.5 px-4">
                    <span className="font-semibold text-slatex-900 block">{item.en}</span>
                    <span className="text-xs text-slate-500">{item.ta}</span>
                  </td>
                  <td data-label="Required" className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                    {item.required}
                  </td>
                  <td data-label="Received" className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                    {item.received}
                  </td>
                  <td data-label="Pending" className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-amber-800 tabular-nums">
                    {item.pending}
                    {item.pledged > 0 && (
                      <span className="block text-[10px] font-semibold text-brand-700">
                        {item.pledged} {item.unit} allocated
                      </span>
                    )}
                  </td>
                  <td data-label="Unit" className="py-2.5 px-4 font-mono text-xs text-slate-500">
                    {item.unit}
                  </td>
                  <td className="rt-status py-2.5 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_TONES[item.status]}`}>{item.status}</span>
                  </td>
                  <td className="rt-actions py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => logDonation(item.id)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold transition cursor-pointer"
                    >
                      + Log Donation
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager paged={paged} />
      </div>
    </div>
  );
}
