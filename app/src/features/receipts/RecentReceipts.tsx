import { useMemo } from 'react';
import { ModeBadge, ReceiptActions, ReceiptTable } from '../../components/ReceiptTable';
import { formatINR, toDisplayDate } from '../../domain/format';
import { receiptKey, withRunningBalance } from '../../domain/receipts';
import { formatMaterials } from '../../domain/requirements';
import type { ReceiptWithBalance } from '../../domain/types';
import { setState, useStore } from '../../state/store';

const LIMITS = [5, 10, 15] as const;
const EMPTY = 'No receipts logged yet.';

const segment = (active: boolean) =>
  `min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${active ? 'bg-white text-slatex-900 shadow-2xs' : 'text-slate-600 hover:text-slatex-900'}`;

function FeedItem({ receipt: r }: { receipt: ReceiptWithBalance }) {
  const materials = formatMaterials(r.materials);
  const meta = [
    toDisplayDate(r.date),
    r.receiptNo && `Receipt #${r.receiptNo}`,
    r.careOf && `C/o ${r.careOf}`,
    r.address,
    r.reference && `Ref: ${r.reference}`,
    r.phoneNo,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="p-3.5 sm:p-4 hover:bg-slate-50/70 transition space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">#{r.serialNo}</span>
            <span className="font-display font-bold text-sm sm:text-base text-slatex-900 break-words">{r.donorName}</span>
            <ModeBadge mode={r.mode} />
          </div>
          <p className="text-xs text-slate-500 mt-1 break-words">{meta}</p>
        </div>
        <div className="text-right shrink-0">
          <p className={`font-display font-bold text-base sm:text-lg ${r.amount > 0 ? 'text-slatex-900' : 'text-amber-700'} tabular-nums`}>
            {r.amount > 0 ? formatINR(r.amount) : 'In-Kind'}
          </p>
          <p className="text-[11px] font-mono text-slate-400 tabular-nums">Bal: {formatINR(r.runningValue)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-1.5 min-w-0">
          {materials && (
            <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-xs font-medium break-words">{materials}</span>
          )}
        </div>
        <ReceiptActions receipt={r} />
      </div>
    </div>
  );
}

export function RecentReceipts() {
  const receipts = useStore(s => s.receipts);
  const limit = useStore(s => s.recentLimit);
  const mode = useStore(s => s.registerMode);
  const recent = useMemo(() => withRunningBalance(receipts).slice(-limit).reverse(), [receipts, limit]);

  return (
    <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden min-w-0">
      <div className="p-3.5 sm:p-5 border-b border-slate-200 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-sm sm:text-base text-slatex-900">Recent Receipts</h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 tabular-nums">
                Last {recent.length} of {receipts.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">Showing latest entries &middot; Running Balance</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs" role="group" aria-label="Receipts to show">
              {LIMITS.map(n => (
                <button
                  key={n}
                  type="button"
                  id={`limit-btn-${n}`}
                  aria-pressed={n === limit}
                  onClick={() => setState({ recentLimit: n })}
                  className={segment(n === limit)}
                >
                  Last {n}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200" role="group" aria-label="Layout">
              <button
                type="button"
                id="view-toggle-feed"
                aria-pressed={mode === 'feed'}
                onClick={() => setState({ registerMode: 'feed' })}
                className={segment(mode === 'feed')}
              >
                Feed
              </button>
              <button
                type="button"
                id="view-toggle-table"
                aria-pressed={mode === 'table'}
                onClick={() => setState({ registerMode: 'table' })}
                className={segment(mode === 'table')}
              >
                Ledger (A:L)
              </button>
            </div>
          </div>
        </div>
      </div>

      {mode === 'feed' ? (
        <div id="register-feed-container" className="divide-y divide-slate-200 max-h-[620px] overflow-y-auto">
          {recent.length === 0 && <div className="p-8 text-center text-xs text-slate-400">{EMPTY}</div>}
          {recent.map(r => (
            <FeedItem key={receiptKey(r)} receipt={r} />
          ))}
        </div>
      ) : (
        <div id="register-table-container" className="rt-wrap overflow-x-auto max-h-[620px] overflow-y-auto">
          <ReceiptTable rows={recent} emptyText={EMPTY} minWidth="min-w-[1020px]" headPadding="py-2.5" />
        </div>
      )}
    </section>
  );
}
