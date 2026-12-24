import { computeCoverage } from '../allocations';
import { getBookNumber } from '../receipts';
import type { Allocation, CatalogItem, Receipt } from '../types';
import { allocationIssues } from './allocations';
import { receiptIssues } from './receipts';
import { requirementIssues, type SkippedRequirement } from './requirements';
import type { Finding, Issue, Severity } from './types';

export type { Finding, Issue, IssueArea, ReceiptPatch, Severity } from './types';
export type { SkippedRequirement } from './requirements';

export interface HubInput {
  receipts: readonly Receipt[];
  allocations: readonly Allocation[];
  catalog: readonly CatalogItem[];
  requirementsFromSheet: boolean;
  skippedRequirements: readonly SkippedRequirement[];
  today: string;
}

const ORDER: Record<Severity, number> = { fix: 0, check: 1, watch: 2 };

/** Every check on the records, most serious first. Only reads; nothing here changes data. */
export function findIssues(d: HubInput): Issue[] {
  const fromAllocations = allocationIssues(d.allocations, d.receipts, d.catalog, d.today);
  // Goods that seem to have arrived already must not count a second time as still coming.
  const arrived = new Set(fromAllocations.filter(i => i.id === 'alloc-arrived').flatMap(i => i.findings.map(f => f.allocationId)));
  const coverage = computeCoverage(
    d.catalog,
    d.receipts,
    d.allocations.filter(a => !arrived.has(a.id)),
  );
  return [
    ...fromAllocations,
    ...receiptIssues(d.receipts, d.catalog, d.today),
    ...requirementIssues(coverage, d.catalog, d.requirementsFromSheet, d.skippedRequirements),
  ].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}

export const findingId = (i: Issue, f: Finding): string => `${i.id}:${f.key}`;

/** Splits off what the person has marked "Not a problem". */
export function splitDismissed(issues: readonly Issue[], dismissed: readonly string[]): { open: Issue[]; hidden: Issue[] } {
  const ids = new Set(dismissed);
  const keep = (hidden: boolean) =>
    issues.map(i => ({ ...i, findings: i.findings.filter(f => ids.has(findingId(i, f)) === hidden) })).filter(i => i.findings.length > 0);
  return { open: keep(false), hidden: keep(true) };
}

export const countFindings = (issues: readonly Issue[], severity: Severity): number =>
  issues.reduce((n, i) => n + (i.severity === severity ? i.findings.length : 0), 0);

export interface BookRisk {
  bookNo: number;
  entered: number;
  /** Receipts with something to fix or check. */
  flagged: number;
  share: number;
}

const MIN_ENTERED = 5;

/** Books where a receipt is most likely to need correcting, from what has been found so far. */
export function riskiestBooks(issues: readonly Issue[], receipts: readonly Receipt[]): BookRisk[] {
  const bySerial = new Map(receipts.map(r => [r.serialNo, getBookNumber(r.receiptNo)]));
  const entered = new Map<number, number>();
  for (const book of bySerial.values()) if (book) entered.set(book, (entered.get(book) ?? 0) + 1);
  const flagged = new Map<number, Set<number>>();
  for (const i of issues) {
    if (i.severity === 'watch' || i.area !== 'receipts') continue;
    for (const { serialNo } of i.findings) {
      const book = serialNo && bySerial.get(serialNo);
      if (book) flagged.set(book, (flagged.get(book) ?? new Set()).add(serialNo));
    }
  }
  return [...flagged]
    .map(([bookNo, set]) => ({ bookNo, entered: entered.get(bookNo)!, flagged: set.size, share: set.size / entered.get(bookNo)! }))
    .filter(b => b.entered >= MIN_ENTERED && b.flagged > 1)
    .sort((a, b) => b.share - a.share)
    .slice(0, 5);
}
