import { useMemo, useState } from 'react';
import { countFindings, riskiestBooks, type Severity } from '../../domain/issues';
import { setState, useStore } from '../../state/store';
import { IssueCard, SEVERITIES } from './IssueCard';
import { useIssues } from './useIssues';

const LEVELS = Object.keys(SEVERITIES) as Severity[];

export function HubView() {
  const { open, hidden } = useIssues();
  const receipts = useStore(s => s.receipts);
  const allocations = useStore(s => s.allocations.length);
  const items = useStore(s => s.catalog.length);
  const level = useStore(s => s.hubSeverity);
  const [showHidden, setShowHidden] = useState(false);
  const books = useMemo(() => riskiestBooks(open, receipts), [open, receipts]);
  const shown = open.filter(i => level === 'all' || i.severity === level);
  const total = open.reduce((n, i) => n + i.findings.length, 0);
  const hiddenCount = hidden.reduce((n, i) => n + i.findings.length, 0);

  return (
    <div id="view-hub" className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5">
        <h2 className="font-display font-bold text-base sm:text-lg text-slatex-900">Predictive Hub</h2>
        <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
          Looks through {receipts.length} receipts, {allocations} allocations and {items} requirement items for mistakes, and works out the likely correction
          from the records around them. It updates whenever the sheet does. Nothing changes until you save.
        </p>
        <div className="flex flex-wrap gap-1.5 mt-3" role="group" aria-label="Show">
          {(['all', ...LEVELS] as const).map(l => (
            <button
              key={l}
              type="button"
              data-level={l}
              aria-pressed={l === level}
              onClick={() => setState({ hubSeverity: l })}
              className={`min-h-[38px] px-3.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${l === level ? 'bg-brand-800 text-white border-brand-800' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}
            >
              {l === 'all' ? 'All' : SEVERITIES[l].label}{' '}
              <span className={`tabular-nums ${l === level ? 'text-brand-100' : 'text-slate-500'}`}>{l === 'all' ? total : countFindings(open, l)}</span>
            </button>
          ))}
        </div>
      </div>

      {books.length > 0 && level !== 'watch' && (
        <section aria-labelledby="hub-books-title" className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 sm:p-5">
          <h3 id="hub-books-title" className="font-display font-bold text-sm sm:text-base text-slatex-900">
            Books most likely to hold more mistakes
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Share of entered receipts with something to fix or check. Compare these with the paper books first.</p>
          <ul id="hub-books" className="mt-3 space-y-2">
            {books.map(b => (
              <li key={b.bookNo} className="grid grid-cols-[4rem_1fr_7rem] items-center gap-3 text-xs">
                <span className="font-semibold text-slatex-900">Book {b.bookNo}</span>
                <span className="h-2 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                  <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.max(2, b.share * 100)}%` }} />
                </span>
                <span className="text-slate-600 tabular-nums text-right">
                  {b.flagged} of {b.entered} ({Math.round(b.share * 100)}%)
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shown.map(i => (
        <IssueCard key={i.id} issue={i} />
      ))}
      {shown.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-10 text-center text-sm text-slate-600">
          {total === 0 ? 'No problems found in the records.' : 'Nothing in this group.'}
        </div>
      )}

      {hiddenCount > 0 && (
        <div className="space-y-4">
          <button
            type="button"
            id="hub-hidden-toggle"
            aria-expanded={showHidden}
            onClick={() => setShowHidden(!showHidden)}
            className="min-h-[42px] text-xs font-semibold text-brand-700 hover:underline cursor-pointer"
          >
            {showHidden ? 'Hide' : 'Show'} {hiddenCount} marked "Not a problem" on this device
          </button>
          {showHidden && hidden.map(i => <IssueCard key={i.id} issue={i} hidden />)}
        </div>
      )}
    </div>
  );
}
