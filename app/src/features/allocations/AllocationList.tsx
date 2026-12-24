import { useEffect, useMemo, useState } from 'react';
import { Pager, usePaged } from '../../components/Pager';
import { deleteAllocation, editAllocation, openAllocationReceipt, setAllocationStatus } from '../../actions/allocations';
import { convertAllocation } from '../../actions/receipts';
import { ALLOC_STATUSES, allocStatusLabel, filterAllocations } from '../../domain/allocations';
import { plural, toDisplayDate } from '../../domain/format';
import { catalogItemFor } from '../../domain/requirements';
import type { Allocation, AllocationStatus, Coverage } from '../../domain/types';
import { printHTML } from '../../lib/browser';
import { allocationSlipHTML } from '../../print/allocationHtml';
import { setState, toast, useStore } from '../../state/store';
import { canWrite, errorMessage } from '../../sync/connection';

const STATUS_TONES: Record<AllocationStatus, string> = {
  Pledged: 'bg-brand-50 text-brand-800 border-brand-200',
  Converted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Cancelled: 'bg-slate-100 text-slate-500 border-slate-200',
};
const BUTTON = 'min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer';
const PLAIN = `${BUTTON} bg-white hover:bg-slate-50 text-slate-700 border-slate-300`;
const DELETE_ARMED_MS = 4000;

/** Asks for a second tap instead of a dialog. */
function DeleteButton({ id }: { id: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), DELETE_ARMED_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <button
      type="button"
      onClick={() => (armed ? void deleteAllocation(id) : setArmed(true))}
      className={`${BUTTON} ${armed ? 'bg-red-600 hover:bg-red-700 text-white border-red-600' : 'bg-white hover:bg-red-50 text-red-700 border-red-200'}`}
    >
      {armed ? 'Tap again to delete' : 'Delete'}
    </button>
  );
}

function AllocationCard({ allocation: a, coverage }: { allocation: Allocation; coverage: ReadonlyMap<number, Coverage> }) {
  const catalog = useStore(s => s.catalog);
  return (
    <article className="p-3.5 sm:p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="font-semibold text-sm text-slatex-900 truncate">{a.donorName}</h3>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_TONES[a.status]}`}>{allocStatusLabel(a.status)}</span>
            {a.status === 'Converted' && a.receiptNo && (
              <span className="text-xs font-semibold text-emerald-700">
                Receipt No {a.receiptNo}
                {a.receiptSerial && ` (#${a.receiptSerial})`}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {a.careOf && `C/o ${a.careOf} · `}
            {a.phoneNo && (
              <>
                <a href={`tel:${a.phoneNo}`} className="font-mono text-brand-700 hover:underline">
                  {a.phoneNo}
                </a>{' '}
                ·{' '}
              </>
            )}
            <span className="font-mono">{toDisplayDate(a.date)}</span>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {a.materials.map((m, i) => {
          const item = catalogItemFor(catalog, m);
          const cov = item && coverage.get(item.id);
          const over =
            a.status === 'Pledged' && cov && cov.free < 0 ? `${m.name} is over-allocated by ${-cov.free} ${cov.unit} across all allocations` : undefined;
          return (
            <span
              key={`${m.name}-${i}`}
              title={over}
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${over ? 'bg-red-50 text-red-800 border-red-200' : 'bg-amber-50 text-amber-900 border-amber-200'}`}
            >
              {m.name} &mdash; {m.qty} {m.unit}
              {over && ' ⚠'}
            </span>
          );
        })}
      </div>
      {a.notes && <p className="text-xs text-slate-600">{a.notes}</p>}
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {a.status === 'Pledged' ? (
          <>
            <button type="button" onClick={() => convertAllocation(a.id)} className={`${BUTTON} bg-brand-800 hover:bg-brand-700 text-white border-brand-800`}>
              Convert to receipt
            </button>
            <button type="button" onClick={() => editAllocation(a.id)} className={PLAIN}>
              Edit
            </button>
            <button type="button" onClick={() => void setAllocationStatus(a.id, 'Cancelled')} className={PLAIN}>
              Cancel
            </button>
          </>
        ) : (
          <>
            {a.status === 'Converted' && (
              <button
                type="button"
                onClick={() => openAllocationReceipt(a)}
                className={`${BUTTON} bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200`}
              >
                Open receipt
              </button>
            )}
            <button type="button" onClick={() => void setAllocationStatus(a.id, 'Pledged')} className={PLAIN}>
              Reopen
            </button>
          </>
        )}
        <button type="button" onClick={() => printHTML(allocationSlipHTML(a, catalog))} className={PLAIN}>
          Print
        </button>
        <DeleteButton id={a.id} />
      </div>
    </article>
  );
}

function SyncNote() {
  const pending = useStore(s => s.allocationOutbox.length);
  const lastError = useStore(s => s.allocationOutbox[0]?.lastError);
  const hasSheet = useStore(s => s.config.spreadsheetId !== '');
  const writable = useStore(canWrite);
  if (pending === 0)
    return (
      <p id="alloc-sync-note" className="text-[11px] text-slate-500">
        {hasSheet ? 'Synced with the "Allocations" tab' : 'Saved on this device'}
      </p>
    );
  return (
    <p id="alloc-sync-note" className="text-[11px] font-medium text-amber-700">
      {writable
        ? `${pending} change(s) waiting to be written to the "Allocations" tab${lastError ? ` (last error: ${lastError})` : ''}`
        : `${pending} change(s) saved on this device only. Sign in to Google to write them to the "Allocations" tab.`}
    </p>
  );
}

export function AllocationList({ coverage }: { coverage: readonly Coverage[] }) {
  const allocations = useStore(s => s.allocations);
  const catalog = useStore(s => s.catalog);
  const status = useStore(s => s.allocStatus);
  const search = useStore(s => s.allocSearch);
  const [making, setMaking] = useState(false);

  const list = useMemo(() => filterAllocations(allocations, status, search), [allocations, status, search]);
  const paged = usePaged('allocations', list, `${status}|${search.trim().toLowerCase()}`);
  const byItem = useMemo(() => new Map(coverage.map(c => [c.id, c])), [coverage]);
  const allocated = coverage.filter(c => c.pledged > 0);
  const over = allocated.filter(c => c.free < 0).length;
  const countOf = (s: AllocationStatus | 'All') => (s === 'All' ? allocations.length : allocations.filter(a => a.status === s).length);

  async function downloadPDF() {
    setMaking(true);
    try {
      const { downloadAllocationPDF } = await import('../../print/allocationPdf');
      const q = search.trim();
      const filterLabel = `${status === 'All' ? 'All statuses' : allocStatusLabel(status)}${q ? ` · search "${q}"` : ''}`;
      await downloadAllocationPDF({ list, coverage, catalog, filterLabel }, status.toLowerCase());
      toast(`Downloaded ${plural(list.length, 'allocation')} as PDF`);
    } catch (err) {
      toast(`Could not make the PDF: ${errorMessage(err)}`, 'error');
    } finally {
      setMaking(false);
    }
  }

  return (
    <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden min-w-0">
      <div className="p-3.5 sm:p-5 border-b border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-base sm:text-lg text-slatex-900">Material Allocations</h2>
              <span
                id="alloc-summary-pill"
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border tabular-nums ${over ? 'bg-red-50 text-red-800 border-red-200' : 'bg-brand-50 text-brand-800 border-brand-200'}`}
              >
                {countOf('Pledged')} open · {allocated.length} items allocated{over > 0 && ` · ${over} over`}
              </span>
            </div>
            <SyncNote />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="search"
              id="alloc-search"
              value={search}
              onChange={e => setState({ allocSearch: e.target.value })}
              placeholder="Search donor, item, phone..."
              aria-label="Search allocations"
              className="flex-1 min-w-0 sm:w-56 min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-xs sm:text-sm focus:outline-none focus:bg-white focus:border-brand-700"
            />
            <button
              type="button"
              id="alloc-pdf-btn"
              disabled={making}
              onClick={() => void downloadPDF()}
              title="Download the allocations shown (current filter and search) as a PDF"
              className="shrink-0 inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-brand-800 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3v12m0 0l-4-4m4 4l4-4M5 21h14" />
              </svg>
              PDF
            </button>
          </div>
        </div>
        <div id="alloc-status-chips" className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {([...ALLOC_STATUSES, 'All'] as const).map(s => (
            <button
              key={s}
              type="button"
              aria-pressed={s === status}
              onClick={() => setState({ allocStatus: s })}
              className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${s === status ? 'bg-brand-800 text-white border-brand-800' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}
            >
              {allocStatusLabel(s)} <span className={`tabular-nums ${s === status ? 'text-brand-100' : 'text-slate-400'}`}>{countOf(s)}</span>
            </button>
          ))}
        </div>
      </div>
      <div id="alloc-list" className="divide-y divide-slate-200">
        {list.length === 0 && (
          <div className="px-4 py-10 text-center text-sm text-slate-500">
            {allocations.length === 0
              ? 'No allocations yet. Record what a donor has promised to bring, then convert it to a receipt when it arrives.'
              : 'No allocations match this filter.'}
          </div>
        )}
        {paged.rows.map(a => (
          <AllocationCard key={a.id} allocation={a} coverage={byItem} />
        ))}
      </div>
      <Pager paged={paged} />
    </section>
  );
}
