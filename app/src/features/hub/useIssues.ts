import { getTodayISO } from '../../domain/format';
import { findIssues, splitDismissed, type HubInput, type Issue } from '../../domain/issues';
import { useStore } from '../../state/store';

function lastResult<K extends readonly unknown[], V>(compute: (...key: K) => V): (...key: K) => V {
  let last: { key: K; value: V } | undefined;
  return (...key) => {
    if (!last || last.key.some((k, i) => k !== key[i])) last = { key, value: compute(...key) };
    return last.value;
  };
}

// The menu and the hub both show these, so they are worked out once for each change in the data.
const issuesOf = lastResult(
  (
    receipts: HubInput['receipts'],
    allocations: HubInput['allocations'],
    catalog: HubInput['catalog'],
    requirementsFromSheet: boolean,
    skippedRequirements: HubInput['skippedRequirements'],
    today: string,
  ) => findIssues({ receipts, allocations, catalog, requirementsFromSheet, skippedRequirements, today }),
);
const split = lastResult((issues: readonly Issue[], dismissed: readonly string[]) => splitDismissed(issues, dismissed));

export function useIssues(): { open: Issue[]; hidden: Issue[] } {
  const issues = issuesOf(
    useStore(s => s.receipts),
    useStore(s => s.allocations),
    useStore(s => s.catalog),
    useStore(s => s.requirementsFromSheet),
    useStore(s => s.skippedRequirements),
    getTodayISO(),
  );
  return split(
    issues,
    useStore(s => s.hubDismissed),
  );
}
