import { percentOf, type DashboardData } from '../../domain/dashboard';
import { formatINR } from '../../domain/format';

/** Two proportion bars: money by channel, and catalog items by status. */
export function DashboardSplits({ data }: { data: DashboardData }) {
  const { totals } = data;
  const cashPct = percentOf(totals.cash, totals.total);
  const onlinePct = percentOf(totals.online, totals.total);
  const channels = [
    { name: 'Cash', amount: totals.cash, pct: cashPct, color: 'bg-emerald-500' },
    { name: 'Online', amount: totals.online, pct: onlinePct, color: 'bg-blue-500' },
    { name: 'Cheque', amount: totals.cheque, pct: totals.total > 0 ? Math.max(0, 100 - cashPct - onlinePct) : 0, color: 'bg-purple-500' },
  ];
  const count = data.progress.length;
  const donePct = percentOf(data.fulfilled, count);
  const partPct = percentOf(data.partial, count);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Collection Channel Split</h3>
            <p className="text-xs text-slate-400 mt-0.5">Proportional share of Cash, Online &amp; Cheque receipts</p>
          </div>
          <span id="dash-monetary-count-badge" className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
            {data.monetaryCount} monetary rows
          </span>
        </div>
        <div id="dash-channel-bar" className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex p-0.5 gap-0.5">
          {totals.total > 0 ? (
            channels.map((c, i) => (
              <div
                key={c.name}
                style={{ width: `${c.pct}%` }}
                className={`${c.color} transition-all ${i === 0 ? 'rounded-l-full' : ''} ${i === channels.length - 1 ? 'rounded-r-full' : ''}`}
              />
            ))
          ) : (
            <div className="w-full bg-slate-200 rounded-full" />
          )}
        </div>
        <div id="dash-channel-legend" className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
          {channels.map(c => (
            <span key={c.name} className="inline-flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${c.color}`} />
              {c.name}: <strong>{formatINR(c.amount)}</strong> ({c.pct}%)
            </span>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Annadhanam &amp; Pooja Inventory ({count} Items)</h3>
            <p className="text-xs text-slate-400 mt-0.5">Overall catalog fulfillment across all logged materials</p>
          </div>
          <span
            id="dash-req-overview-badge"
            className="text-xs font-mono font-semibold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 tabular-nums"
          >
            {data.fulfilled} Fulfilled
          </span>
        </div>
        <div id="dash-req-bar" className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex p-0.5 gap-0.5">
          <div style={{ width: `${donePct}%` }} className="bg-emerald-500 rounded-l-full" />
          <div style={{ width: `${partPct}%` }} className="bg-amber-400" />
          <div style={{ width: `${Math.max(0, 100 - donePct - partPct)}%` }} className="bg-slate-200 rounded-r-full" />
        </div>
        <div id="dash-req-legend" className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
          <span>
            Fulfilled: <strong className="text-emerald-700">{data.fulfilled}</strong>
          </span>
          <span>
            In Progress: <strong className="text-amber-700">{data.partial}</strong>
          </span>
          <span>
            Pending: <strong>{count - data.fulfilled - data.partial}</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
