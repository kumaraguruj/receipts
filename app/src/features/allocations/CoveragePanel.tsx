import { Pager, usePaged } from '../../components/Pager';
import { rateUnit, summarizeCoverage, valueOf, valueTotals, type CoverageMode } from '../../domain/allocations';
import { formatINR, plural } from '../../domain/format';
import type { Coverage } from '../../domain/types';
import { printHTML } from '../../lib/browser';
import { coverageHTML } from '../../print/allocationHtml';
import { setState, useStore } from '../../state/store';

const MODES: readonly { id: CoverageMode; label: string }[] = [
  { id: 'pledged', label: 'Allocated' },
  { id: 'all', label: 'All needed' },
];
const NUM = 'py-2 px-4 text-right font-mono text-xs tabular-nums';

function Value({ item, qty }: { item: Coverage; qty: number }) {
  const value = valueOf(item, qty);
  return value > 0 && <span className="block text-[10px] font-medium">{formatINR(value)}</span>;
}

export function CoveragePanel({ coverage }: { coverage: readonly Coverage[] }) {
  const mode = useStore(s => s.coverageMode);
  const { rows, allocated, over, unallocated } = summarizeCoverage(coverage, mode);
  // On screen the tightest items come first; the full list stays in item order.
  const ordered = mode === 'all' ? rows : [...rows].sort((a, b) => a.free - b.free || a.id - b.id);
  const paged = usePaged('alloc-coverage', ordered, mode);
  const totals = valueTotals(rows);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold text-sm text-slatex-900 mr-auto">Allocated vs still needed</h3>
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200" role="group" aria-label="Rows to show">
            {MODES.map(m => (
              <button
                key={m.id}
                type="button"
                data-cov-mode={m.id}
                aria-pressed={m.id === mode}
                onClick={() => setState({ coverageMode: m.id })}
                className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${m.id === mode ? 'bg-white text-brand-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            title="Print this table (current view)"
            onClick={() => printHTML(coverageHTML(coverage, mode))}
            className="shrink-0 min-h-[32px] px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-[11px] font-semibold transition cursor-pointer"
          >
            Print
          </button>
        </div>
        <p id="alloc-coverage-totals" className="text-[11px] font-semibold text-slate-600 mt-1">
          Provisions only · {allocated} allocated · {over} over · {unallocated} not allocated yet
        </p>
        <p className="text-[11px] text-slate-500">
          Provisions only, open allocations only. "Open" is what is still needed after receipts and allocations. Updates as allocations, receipts and the sheet
          change.
        </p>
      </div>
      <div className="max-h-[360px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-2 px-4">Item</th>
              <th className="py-2 px-4 text-right">Needed</th>
              <th className="py-2 px-4 text-right">Allocated</th>
              <th className="py-2 px-4 text-right">Open</th>
            </tr>
          </thead>
          <tbody id="alloc-coverage-body" className="divide-y divide-slate-100">
            {ordered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                  Provisions in open allocations show here against what is still needed.
                </td>
              </tr>
            )}
            {paged.rows.map(c => (
              <tr key={c.id}>
                <td className="py-2 px-4">
                  <span className="font-semibold text-slatex-900">{c.en}</span>{' '}
                  <span className="text-[11px] text-slate-400">{c.pledgeCount ? plural(c.pledgeCount, 'donor') : 'no allocation'}</span>
                  <span className="block text-[11px] font-mono text-slate-500">{Number(c.rate) > 0 ? `${formatINR(c.rate)}/${rateUnit(c)}` : 'no rate'}</span>
                </td>
                <td className={NUM}>
                  {c.pending} {c.unit}
                </td>
                <td className={`${NUM} text-brand-700 font-semibold`}>
                  {c.pledged}
                  <Value item={c} qty={c.pledged} />
                </td>
                <td className={`${NUM} font-semibold ${c.free < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  {c.free < 0 ? `${-c.free} over` : c.free}
                  <Value item={c} qty={c.free} />
                </td>
              </tr>
            ))}
          </tbody>
          {ordered.length > 0 && (
            <tfoot className="border-t-2 border-slate-200">
              <tr className="bg-slate-50 font-semibold">
                <td className="py-2 px-4 text-xs text-slatex-900">
                  Total value{totals.noRate > 0 && <span className="font-normal text-slate-400"> ({totals.noRate} without rate)</span>}
                </td>
                <td className={NUM}>{formatINR(totals.needed)}</td>
                <td className={`${NUM} text-brand-700`}>{formatINR(totals.pledged)}</td>
                <td className={`${NUM} text-emerald-700`}>{formatINR(totals.open)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <Pager paged={paged} />
    </div>
  );
}
