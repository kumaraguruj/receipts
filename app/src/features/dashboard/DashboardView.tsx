import { useMemo } from 'react';
import { MultiSelect } from '../../components/MultiSelect';
import { useReceiptFilters } from '../../components/useReceiptFilters';
import { computeDashboard, summaryText } from '../../domain/dashboard';
import { hasFilters, matchesFilters, NO_FILTERS, type FilterOption } from '../../domain/receipts';
import { copyText } from '../../lib/browser';
import { setState, toast, useStore } from '../../state/store';
import { errorMessage } from '../../sync/connection';
import { BookTable } from './BookTable';
import { copyFormulas } from './copyFormulas';
import { DashboardAnalytics } from './DashboardAnalytics';
import { DashboardKpis } from './DashboardKpis';
import { DashboardPivot } from './DashboardPivot';
import { DashboardSplits } from './DashboardSplits';

export function DashboardView() {
  const receipts = useStore(s => s.receipts);
  const catalog = useStore(s => s.catalog);
  const { filters, options, setFilter } = useReceiptFilters('dashFilters');
  const list = useMemo(() => receipts.filter(r => matchesFilters(r, filters)), [receipts, filters]);
  const data = useMemo(() => computeDashboard(list, catalog), [list, catalog]);
  const filtered = hasFilters(filters);
  const count = catalog.length;

  /** Loads the PDF library only when a report is asked for. */
  async function downloadPDF() {
    const labels = (opts: FilterOption[], picked: string[]) =>
      opts
        .filter(o => picked.includes(o.value))
        .map(o => o.label)
        .join(', ');
    const filterLine = [
      ['Careoff', labels(options.careoffs, filters.careoffs)],
      ['Books', labels(options.books, filters.books)],
      ['Dates', labels(options.dates, filters.dates)],
    ]
      .filter(([, picked]) => picked)
      .map(([name, picked]) => `${name}: ${picked}`)
      .join(' | ');
    try {
      const { downloadDashboardPDF } = await import('../../print/dashboardPdf');
      await downloadDashboardPDF(data, filterLine);
      toast('Dashboard PDF Report downloaded!');
    } catch (err) {
      toast(`Could not make the PDF: ${errorMessage(err)}`, 'error');
    }
  }

  return (
    <div id="view-dashboard" className="space-y-4 sm:space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200">
              Executive Cockpit
            </span>
            {filtered && (
              <span id="dash-active-filter-badge" className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                Filtered View
              </span>
            )}
          </div>
          <h2 className="font-display font-bold text-base sm:text-lg text-slatex-900 mt-1">Sri Ayyappa Swami Seva Sangam &mdash; 2026 Sheet Dashboard</h2>
          <p className="text-xs text-slate-500">
            Live aggregation of <code className="font-mono">Receipts</code>, <code className="font-mono">Careoff</code> &amp;{' '}
            <code className="font-mono">Requirements ({count})</code>
          </p>
        </div>
        <div className="dash-filters grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2">
          <MultiSelect
            id="dash-filter-careoff"
            className="ms-dash"
            allLabel="All Careoffs"
            noun="Careoffs"
            searchable
            options={options.careoffs}
            selected={filters.careoffs}
            onChange={v => setFilter('careoffs', v)}
          />
          <MultiSelect
            id="dash-filter-book"
            className="ms-dash"
            allLabel="All 20 Books (001-1000)"
            noun="Books"
            searchable
            options={options.books}
            selected={filters.books}
            onChange={v => setFilter('books', v)}
          />
          <MultiSelect
            id="dash-filter-date"
            className="ms-dash"
            allLabel="All Dates"
            noun="Dates"
            searchable
            options={options.dates}
            selected={filters.dates}
            onChange={v => setFilter('dates', v)}
          />
          {filtered && (
            <button
              type="button"
              onClick={() => setState({ dashFilters: NO_FILTERS })}
              id="dash-reset-filter-btn"
              className="w-full sm:w-auto min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              Reset Filters
            </button>
          )}
          <button
            type="button"
            id="dash-pdf-btn"
            onClick={() => void downloadPDF()}
            className="w-full sm:w-auto min-h-[40px] px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5"
            title="Download a formatted multi-table PDF report with KPI cards and all dashboard data"
          >
            <span>&#8681; Download Report (PDF)</span>
          </button>
          <button
            type="button"
            onClick={copyFormulas}
            className="w-full sm:w-auto min-h-[40px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-2xs transition cursor-pointer whitespace-nowrap"
            title="Copy live Google Sheets formulas (=SUMIF, =COUNTIF, =QUERY) to paste into Dashboard!A1"
          >
            Copy Sheet Formulas (A1)
          </button>
          <button
            type="button"
            onClick={() => void copyText(summaryText(list), 'Dashboard summary copied!')}
            className="w-full sm:w-auto min-h-[40px] px-3.5 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-700 text-white text-xs font-semibold shadow-2xs transition cursor-pointer whitespace-nowrap"
          >
            Copy Summary
          </button>
        </div>
      </div>
      <DashboardKpis data={data} />
      <DashboardSplits data={data} />
      <DashboardAnalytics data={data} />
      <DashboardPivot data={data} list={list} />
      <BookTable books={data.books} list={list} />
    </div>
  );
}
