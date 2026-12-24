import { openTab } from '../../actions/receipts';
import { percentOf, type DashboardData } from '../../domain/dashboard';
import { formatINR } from '../../domain/format';

export function DashboardKpis({ data }: { data: DashboardData }) {
  const { totals } = data;
  const digital = totals.online + totals.cheque;
  const count = data.progress.length;
  return (
    <section aria-label="Key Financial Summary" className="dash-kpis grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Collection</span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Running Bal</span>
          </div>
          <p id="kpi-total-amount" className="mt-2 font-display font-bold text-2xl sm:text-3xl text-slatex-900 tabular-nums">
            {formatINR(totals.total)}
          </p>
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span id="kpi-total-sub" className="tabular-nums">
            {totals.count} receipts logged
          </span>
          <span id="kpi-avg-gift" className="font-mono font-semibold text-slate-700 tabular-nums">
            Avg: {formatINR(data.avgGift)}
          </span>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Cash In Hand</span>
            <span id="kpi-cash-pct" className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
              {percentOf(totals.cash, totals.total)}%
            </span>
          </div>
          <p id="kpi-cash-amount" className="mt-2 font-display font-bold text-2xl sm:text-3xl text-emerald-700 tabular-nums">
            {formatINR(totals.cash)}
          </p>
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span id="kpi-cash-count" className="tabular-nums">
            {data.cashCount} cash receipts
          </span>
          <span className="text-emerald-700 font-medium">Physical Treasury</span>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Online + Cheque</span>
            <span id="kpi-digital-pct" className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
              {percentOf(digital, totals.total)}%
            </span>
          </div>
          <p id="kpi-digital-amount" className="mt-2 font-display font-bold text-2xl sm:text-3xl text-blue-700 tabular-nums">
            {formatINR(digital)}
          </p>
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span id="kpi-digital-sub" className="tabular-nums">
            Online: {formatINR(totals.online)} · Chq: {formatINR(totals.cheque)}
          </span>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">In-Kind Items</span>
            <span id="kpi-req-pct" className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              {percentOf(data.fulfilled, count)}%
            </span>
          </div>
          <p id="kpi-materials-status" className="mt-2 font-display font-bold text-2xl sm:text-3xl text-amber-700 tabular-nums">
            {data.fulfilled} / {count}
          </p>
        </div>
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span id="kpi-materials-sub" className="tabular-nums">
            {data.materialReceipts} material contributions
          </span>
          <button type="button" onClick={() => openTab('requirements')} className="text-brand-700 font-semibold hover:underline cursor-pointer">
            View {count} &rarr;
          </button>
        </div>
      </div>
    </section>
  );
}
