import { useState } from 'react';
import { editAllocation } from '../../actions/allocations';
import { dismissFinding, editWithSuggestion, linkAllocation, restoreFinding } from '../../actions/hub';
import { editReceipt } from '../../actions/receipts';
import { findingId, type Finding, type Issue, type Severity } from '../../domain/issues';

const BUTTON = 'min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer';
const PLAIN = `${BUTTON} bg-white hover:bg-slate-50 text-slate-700 border-slate-300`;
const MAIN = `${BUTTON} bg-brand-800 hover:bg-brand-700 text-white border-brand-800`;
const FIRST_ROWS = 5;

export const SEVERITIES: Record<Severity, { label: string; tone: string }> = {
  fix: { label: 'To fix', tone: 'bg-red-50 text-red-800 border-red-200' },
  check: { label: 'To check', tone: 'bg-amber-50 text-amber-900 border-amber-200' },
  watch: { label: 'Good to know', tone: 'bg-slate-100 text-slate-700 border-slate-200' },
};

/** Writes to the Allocations tab, so it asks once more. */
function LinkButton({ allocationId, link }: { allocationId: string; link: NonNullable<Finding['link']> }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!sure)
    return (
      <button type="button" className={MAIN} onClick={() => setSure(true)}>
        Link to Receipt No {link.receiptNo}
      </button>
    );
  return (
    <button
      type="button"
      className={MAIN}
      disabled={busy}
      onBlur={() => setSure(false)}
      onClick={() => {
        setBusy(true);
        void linkAllocation(allocationId, link.serialNo).finally(() => setBusy(false));
      }}
    >
      Yes, mark as received on No {link.receiptNo}
    </button>
  );
}

function FindingRow({ issue, finding: f, hidden }: { issue: Issue; finding: Finding; hidden: boolean }) {
  const { serialNo, patch, allocationId, link } = f;
  return (
    <li className="px-4 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-6">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slatex-900 break-words">{f.title}</p>
        <p className="text-xs text-slate-600 break-words">{f.detail}</p>
        {f.suggestion && <p className="text-xs text-brand-800 font-medium break-words mt-0.5">{f.suggestion}</p>}
      </div>
      <div className="flex flex-wrap gap-1.5 lg:justify-end shrink-0">
        {hidden ? (
          <button type="button" className={PLAIN} onClick={() => restoreFinding(issue, f)}>
            Show again
          </button>
        ) : (
          <>
            {serialNo && patch && (
              <button type="button" className={MAIN} onClick={() => editWithSuggestion(serialNo, patch)}>
                Review fix
              </button>
            )}
            {serialNo && !patch && (
              <button type="button" className={PLAIN} onClick={() => editReceipt(serialNo)}>
                Open receipt
              </button>
            )}
            {allocationId && link && <LinkButton allocationId={allocationId} link={link} />}
            {allocationId && !link && (
              <button type="button" className={PLAIN} onClick={() => editAllocation(allocationId)}>
                Open allocation
              </button>
            )}
            <button type="button" className={PLAIN} onClick={() => dismissFinding(issue, f)}>
              Not a problem
            </button>
          </>
        )}
      </div>
    </li>
  );
}

export function IssueCard({ issue, hidden = false }: { issue: Issue; hidden?: boolean }) {
  const [all, setAll] = useState(false);
  const { label, tone } = SEVERITIES[issue.severity];
  const total = issue.findings.length;
  return (
    <section data-issue={issue.id} aria-label={issue.title} className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden min-w-0">
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display font-bold text-sm sm:text-base text-slatex-900">{issue.title}</h3>
          <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold tabular-nums ${tone}`}>
            {total} {label.toLowerCase()}
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">{issue.why}</p>
      </div>
      <ul className="divide-y divide-slate-100">
        {(all ? issue.findings : issue.findings.slice(0, FIRST_ROWS)).map(f => (
          <FindingRow key={findingId(issue, f)} issue={issue} finding={f} hidden={hidden} />
        ))}
      </ul>
      {total > FIRST_ROWS && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="w-full min-h-[42px] px-4 border-t border-slate-200 text-xs font-semibold text-brand-700 hover:bg-slate-50 cursor-pointer"
        >
          {all ? 'Show fewer' : `Show ${total - FIRST_ROWS} more`}
        </button>
      )}
    </section>
  );
}
