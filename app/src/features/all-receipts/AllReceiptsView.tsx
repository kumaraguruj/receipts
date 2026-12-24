import { useMemo } from 'react';
import { Pager, usePaged } from '../../components/Pager';
import { openTab } from '../../actions/receipts';
import { MultiSelect } from '../../components/MultiSelect';
import { ReceiptTable } from '../../components/ReceiptTable';
import { useReceiptFilters } from '../../components/useReceiptFilters';
import { formatINR } from '../../domain/format';
import { hasFilters, matchesFilters, matchesReceiptQuery, NO_FILTERS, receiptsToTSV, withRunningBalance } from '../../domain/receipts';
import { copyText } from '../../lib/browser';
import { setState, useStore } from '../../state/store';

const BUTTON = 'min-h-[40px] py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer';

export function AllReceiptsView() {
  const receipts = useStore(s => s.receipts);
  const search = useStore(s => s.registerSearch);
  const { filters, options, setFilter } = useReceiptFilters('registerFilters');

  const rows = useMemo(
    () => withRunningBalance(receipts).filter(r => matchesFilters(r, filters) && matchesReceiptQuery(r, search)),
    [receipts, filters, search],
  );
  const newestFirst = useMemo(() => [...rows].reverse(), [rows]);
  const paged = usePaged('all-receipts', newestFirst, JSON.stringify([search.trim().toLowerCase(), filters]));
  const total = formatINR(rows.reduce((sum, r) => sum + r.amount, 0));
  const filtered = search.trim() !== '' || hasFilters(filters);

  return (
    <div id="view-all-receipts" className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-base sm:text-lg text-slatex-900">All Receipts Master Register</h2>
              <span
                id="all-rcpt-count-badge"
                className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-50 text-brand-800 border border-brand-200 tabular-nums"
              >
                {rows.length} of {receipts.length} receipts
              </span>
              <span
                id="all-rcpt-total-badge"
                className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums"
              >
                Filtered Total: {total}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete sheet register (<code className="font-mono">A:L</code>) with instant search, Mode, Careoff, Book &amp; Date filters
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filtered && (
              <button
                type="button"
                id="all-rcpt-reset-btn"
                onClick={() => setState({ registerSearch: '', registerFilters: NO_FILTERS })}
                className={`${BUTTON} px-3 bg-slate-100 hover:bg-slate-200 text-slate-700`}
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={() => void copyText(receiptsToTSV(rows), `Copied ${rows.length} filtered rows (TSV)!`)}
              className={`${BUTTON} flex-1 sm:flex-initial px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs whitespace-nowrap`}
            >
              Copy Filtered (TSV)
            </button>
            <button
              type="button"
              onClick={() => openTab('receipts')}
              className={`${BUTTON} flex-1 sm:flex-initial px-3.5 bg-brand-800 hover:bg-brand-700 text-white shadow-2xs whitespace-nowrap`}
            >
              + New Receipt
            </button>
          </div>
        </div>

        <div className="p-3.5 sm:p-4 bg-slate-50/80 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="sm:col-span-2">
            <input
              type="search"
              id="all-rcpt-search"
              value={search}
              onChange={e => setState({ registerSearch: e.target.value })}
              placeholder="Search donor, receipt #, phone, address, reference, item..."
              aria-label="Search receipts"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs sm:text-sm text-slatex-900 placeholder-slate-400 focus:outline-none focus:border-brand-700"
            />
          </div>
          <div>
            <MultiSelect
              id="all-rcpt-filter-mode"
              allLabel="All Modes"
              noun="Modes"
              options={options.modes}
              selected={filters.modes}
              onChange={v => setFilter('modes', v)}
            />
          </div>
          <div>
            <MultiSelect
              id="all-rcpt-filter-careoff"
              allLabel="All Careoffs"
              noun="Careoffs"
              searchable
              options={options.careoffs}
              selected={filters.careoffs}
              onChange={v => setFilter('careoffs', v)}
            />
          </div>
          <div>
            <MultiSelect
              id="all-rcpt-filter-book"
              allLabel="All 20 Books (001-1000)"
              noun="Books"
              searchable
              options={options.books}
              selected={filters.books}
              onChange={v => setFilter('books', v)}
            />
          </div>
          <div>
            <MultiSelect
              id="all-rcpt-filter-date"
              allLabel="All Dates"
              noun="Dates"
              searchable
              options={options.dates}
              selected={filters.dates}
              onChange={v => setFilter('dates', v)}
            />
          </div>
        </div>

        <div className="rt-wrap overflow-x-auto max-h-[680px] overflow-y-auto">
          <ReceiptTable
            rows={paged.rows}
            emptyText="No matching receipts found."
            minWidth="min-w-[1060px]"
            headPadding="py-3"
            foot={
              rows.length > 0 && (
                <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slatex-900 sticky bottom-0">
                  <tr>
                    <td colSpan={9} className="py-2.5 px-3 text-xs uppercase tracking-wider text-slate-500">
                      Total ({rows.length} rows)
                    </td>
                    <td data-label="Amount" className="py-2.5 px-3 text-right font-display font-bold text-sm text-brand-800 tabular-nums">
                      {total}
                    </td>
                    <td colSpan={3}></td>
                  </tr>
                </tfoot>
              )
            }
          />
        </div>
        <Pager paged={paged} />
      </div>
    </div>
  );
}
