import { useRef } from 'react';
import { Pager, usePaged } from '../../components/Pager';
import { openBookInRegister } from '../../actions/receipts';
import { RECEIPTS_PER_BOOK } from '../../domain/catalog';
import { bookwiseTSV, type BookRow, type GroupTotals } from '../../domain/dashboard';
import { formatINR } from '../../domain/format';
import type { ReceiptFilters } from '../../domain/receipts';
import type { Receipt } from '../../domain/types';
import { copyText } from '../../lib/browser';
import { getState, setState, useStore } from '../../state/store';

/** The filter waits briefly, so the page does not shift under the second click of a double-click. */
const FILTER_DELAY_MS = 300;
const DOUBLE_CLICK_MS = 500;

const bookLabel = (bookNo: number) => String(bookNo).padStart(2, '0');

function toggleBookFilter(bookNo: number): void {
  const { dashFilters } = getState();
  const value = String(bookNo);
  const books = dashFilters.books.includes(value) ? dashFilters.books.filter(b => b !== value) : [...dashFilters.books, value];
  setState({ dashFilters: { ...dashFilters, books } });
}

/** One click filters the dashboard by that book; a second click opens it in All Receipts instead. */
function useBookClicks(): (bookNo: number) => void {
  const last = useRef<{ bookNo: number; at: number; timer: ReturnType<typeof setTimeout>; before: ReceiptFilters | null } | null>(null);
  return bookNo => {
    const prev = last.current;
    const now = Date.now();
    if (prev?.bookNo === bookNo && now - prev.at <= DOUBLE_CLICK_MS) {
      last.current = null;
      clearTimeout(prev.timer);
      if (prev.before) setState({ dashFilters: prev.before }); // a slow double-click: undo what the first click did
      openBookInRegister(bookNo);
      return;
    }
    const click = {
      bookNo,
      at: now,
      before: null as ReceiptFilters | null,
      timer: setTimeout(() => {
        click.before = getState().dashFilters;
        toggleBookFilter(bookNo);
      }, FILTER_DELAY_MS),
    };
    last.current = click;
  };
}

export function BookTable({ books, list }: { books: readonly BookRow[]; list: readonly Receipt[] }) {
  const showEmpty = useStore(s => s.dashEmptyBooks);
  const clickBook = useBookClicks();
  const visible = showEmpty ? books : books.filter(b => b.count > 0);
  const filterKey = useStore(s => JSON.stringify(s.dashFilters));
  const paged = usePaged('dash-books', visible, `${filterKey}|${showEmpty}`);
  const sum = (key: keyof GroupTotals) => books.reduce((s, b) => s + b[key], 0);
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Receipt Book Wise Collections (20 Books &middot; 50 Receipts / Book)</h3>
            <span
              id="dashboard-books-active-badge"
              className="text-[11px] font-mono px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200 tabular-nums"
            >
              {books.filter(b => b.count > 0).length} / {books.length} Books Active
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Grouped by <code className="font-mono">Receipt No</code> (<code className="font-mono">001-050</code> = Book 1,{' '}
            <code className="font-mono">051-100</code> = Book 2, &hellip;, <code className="font-mono">951-1000</code> = Book 20). Click a book to filter the
            dashboard; double-click to open its receipts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              id="dash-show-empty-books"
              checked={showEmpty}
              onChange={e => setState({ dashEmptyBooks: e.target.checked })}
              className="rounded border-slate-300 text-brand-700 focus:ring-brand-600 cursor-pointer"
            />
            <span>Show all 20 books</span>
          </label>
          <button
            type="button"
            onClick={() => void copyText(bookwiseTSV(list), 'Book-wise collection table (TSV) copied!')}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            Copy Book Wise (TSV)
          </button>
        </div>
      </div>
      <div className="overflow-x-auto max-w-full rounded-xl border border-slate-200 max-h-[520px] overflow-y-auto">
        <table className="w-full min-w-[680px] text-left border-collapse text-xs sm:text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500 sticky top-0 z-10">
            <tr>
              <th className="py-2.5 px-3">Book #</th>
              <th className="py-2.5 px-3">Receipt Range</th>
              <th className="py-2.5 px-2.5 text-right">Used Leaves</th>
              <th className="py-2.5 px-3">Assigned Careoff(s)</th>
              <th className="py-2.5 px-2.5 text-right text-emerald-700">Cash (₹)</th>
              <th className="py-2.5 px-2.5 text-right text-blue-700">Online (₹)</th>
              <th className="py-2.5 px-2.5 text-right text-purple-700">Cheque (₹)</th>
              <th className="py-2.5 px-2.5 text-right text-amber-800">Materials</th>
              <th className="py-2.5 px-3 text-right font-bold text-slatex-900">Book Total (₹)</th>
            </tr>
          </thead>
          <tbody id="dashboard-bookwise-tbody" className="divide-y divide-slate-200">
            {paged.rows.map(b => (
              <tr
                key={b.bookNo}
                onClick={() => clickBook(b.bookNo)}
                title={`Click to filter the dashboard. Double-click to open Book ${bookLabel(b.bookNo)} in All Receipts.`}
                style={{ touchAction: 'manipulation' }}
                className={`hover:bg-brand-50/50 cursor-pointer transition ${b.count > 0 ? '' : 'opacity-60'}`}
              >
                <td className="py-2 px-3 font-mono text-xs font-bold text-brand-800">Book {bookLabel(b.bookNo)}</td>
                <td className="py-2 px-3 font-mono text-xs text-slate-600">{b.rangeLabel}</td>
                <td className="py-2 px-2.5 text-right font-mono text-xs tabular-nums">
                  {b.count} / {RECEIPTS_PER_BOOK}
                </td>
                <td className="py-2 px-3 text-xs text-slate-600">{b.careoffs || '—'}</td>
                <td className="py-2 px-2.5 text-right font-mono text-xs text-emerald-700 tabular-nums">{b.cash ? formatINR(b.cash) : '—'}</td>
                <td className="py-2 px-2.5 text-right font-mono text-xs text-blue-700 tabular-nums">{b.online ? formatINR(b.online) : '—'}</td>
                <td className="py-2 px-2.5 text-right font-mono text-xs text-purple-700 tabular-nums">{b.cheque ? formatINR(b.cheque) : '—'}</td>
                <td className="py-2 px-2.5 text-right font-mono text-xs text-amber-800 tabular-nums">{b.items || '—'}</td>
                <td className="py-2 px-3 text-right font-bold tabular-nums">{formatINR(b.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot id="dashboard-bookwise-tfoot" className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slatex-900 sticky bottom-0">
            <tr>
              <td colSpan={2} className="py-2.5 px-3 text-xs">
                Books 01–20 Subtotal
              </td>
              <td className="py-2.5 px-2.5 text-right font-mono text-xs tabular-nums">
                {sum('count')} / {books.length * RECEIPTS_PER_BOOK}
              </td>
              <td className="py-2.5 px-3 text-xs text-slate-400">Numbered receipts 001–1000</td>
              <td className="py-2.5 px-2.5 text-right font-mono text-xs text-emerald-700 tabular-nums">{formatINR(sum('cash'))}</td>
              <td className="py-2.5 px-2.5 text-right font-mono text-xs text-blue-700 tabular-nums">{formatINR(sum('online'))}</td>
              <td className="py-2.5 px-2.5 text-right font-mono text-xs text-purple-700 tabular-nums">{formatINR(sum('cheque'))}</td>
              <td className="py-2.5 px-2.5 text-right font-mono text-xs text-amber-800 tabular-nums">{sum('items')}</td>
              <td className="py-2.5 px-3 text-right font-bold tabular-nums">{formatINR(sum('total'))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Pager paged={paged} />
    </div>
  );
}
