import { plural, toDisplayDate } from '../format';
import { normalizeReceiptNo } from '../receipts';
import { catalogItemFor, formatMaterials } from '../requirements';
import type { Allocation, CatalogItem, Material, Receipt } from '../types';
import { daysBetween } from './receipts';
import { convertQty, isCancelled, oneEditApart, squash } from './text';
import { issue, type Finding, type Issue } from './types';

const WAITING_DAYS = 7;
/** Goods are sometimes receipted a little before the allocation is written down. */
const EARLY_DAYS = 3;
const MIN_SHARE = 0.5;

const words = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(w => w.length >= 4);

function sameDonor(a: Allocation, r: Receipt): boolean {
  if (a.phoneNo && a.phoneNo === r.phoneNo) return true;
  if (squash(a.donorName) === squash(r.donorName)) return true;
  const theirs = words(r.donorName);
  // Names are often written from memory: Murugesan and Murugesen.
  return words(a.donorName).some(w => theirs.some(t => t === w || (w.length >= 6 && oneEditApart(w, t))));
}

interface Match {
  allocation: Allocation;
  receipt: Receipt;
  donor: boolean;
  /** Everything promised is on the receipt, in the same quantities. */
  complete: boolean;
  score: number;
}

function matchOf(allocation: Allocation, receipt: Receipt, catalog: readonly CatalogItem[]): Match | null {
  if (receipt.materials.length === 0 || daysBetween(allocation.date, receipt.date) < -EARLY_DAYS) return null;
  const inItemUnit = (m: Material, item: CatalogItem) => convertQty(m.qty, m.unit, item.unit) ?? m.qty;
  let [shared, exact, most] = [0, 0, 0];
  for (const m of allocation.materials) {
    const item = catalogItemFor(catalog, m);
    const got = item && receipt.materials.find(x => catalogItemFor(catalog, x)?.id === item.id);
    if (!got) continue;
    shared++;
    if (inItemUnit(got, item) === inItemUnit(m, item)) exact++;
    most = Math.max(most, inItemUnit(got, item) / inItemUnit(m, item));
  }
  const donor = sameDonor(allocation, receipt);
  // Without the donor's name, everything promised must be there in the exact quantity.
  const complete = shared > 0 && exact === allocation.materials.length;
  // With it, a small gift of the same item is still not the promised one.
  if (!complete && (!donor || most < MIN_SHARE)) return null;
  return { allocation, receipt, donor, complete, score: (donor ? 10 : 0) + exact * 2 + shared };
}

export function allocationIssues(allocations: readonly Allocation[], receipts: readonly Receipt[], catalog: readonly CatalogItem[], today: string): Issue[] {
  const open = allocations.filter(a => a.status === 'Pledged');
  const converted = allocations.filter(a => a.status === 'Converted');
  const byNo = new Map(receipts.map(r => [normalizeReceiptNo(r.receiptNo), r]));
  const taken = new Set(converted.map(a => normalizeReceiptNo(a.receiptNo)));
  const free = receipts.filter(r => !isCancelled(r) && !taken.has(normalizeReceiptNo(r.receiptNo)));

  // Best matches first; each receipt answers one allocation.
  const matched = new Map<string, Match>();
  const used = new Set<Receipt>();
  const candidates = open.flatMap(a => free.flatMap(r => matchOf(a, r, catalog) ?? [])).sort((a, b) => b.score - a.score);
  for (const m of candidates) {
    if (matched.has(m.allocation.id) || used.has(m.receipt)) continue;
    matched.set(m.allocation.id, m);
    used.add(m.receipt);
  }

  const arrived = [...matched.values()].map(({ allocation: a, receipt: r, donor, complete }): Finding => ({
    key: `${a.id}>${r.serialNo}|${formatMaterials(r.materials)}`,
    title: `${a.donorName}: ${formatMaterials(a.materials)}`,
    detail: `Receipt No ${r.receiptNo} (${r.donorName}, ${toDisplayDate(r.date)}) lists ${formatMaterials(r.materials)}.`,
    suggestion: donor
      ? complete
        ? 'Likely the same gift: the donor and goods match.'
        : 'Likely the same gift: the donor matches, but the goods or quantities differ. Linking notes anything that came in short.'
      : 'Possibly the same gift: the goods match exactly, but the donor name is different.',
    allocationId: a.id,
    link: { serialNo: r.serialNo, receiptNo: r.receiptNo },
  }));
  const waiting = open
    .filter(a => !matched.has(a.id) && daysBetween(a.date, today) >= WAITING_DAYS)
    .map((a): Finding => ({
      key: `${a.id}|${a.date}`,
      title: `${a.donorName}: ${formatMaterials(a.materials)}`,
      detail: `Allocated on ${toDisplayDate(a.date)}, ${plural(daysBetween(a.date, today), 'day')} ago. No receipt matches it.`,
      suggestion: a.phoneNo ? `Call ${a.phoneNo}, or cancel the allocation.` : 'Ask the donor, or cancel the allocation.',
      allocationId: a.id,
    }));
  const lost = converted
    .filter(a => !byNo.has(normalizeReceiptNo(a.receiptNo)))
    .map((a): Finding => ({
      key: `${a.id}|${a.receiptNo}`,
      title: `${a.donorName}: ${formatMaterials(a.materials)}`,
      detail: `Marked as received on Receipt No ${a.receiptNo || '(blank)'}, which is not in the register.`,
      suggestion: 'Correct the receipt number, or reopen the allocation.',
      allocationId: a.id,
    }));
  return [
    ...issue(
      'alloc-arrived',
      'fix',
      'allocations',
      'Open allocations that seem to have arrived',
      'The goods are counted twice, as received and as still promised, so items look covered when they are not. Linking marks the allocation as converted; it does not make a new receipt.',
      arrived,
    ),
    ...issue('alloc-lost', 'fix', 'allocations', 'Converted allocations without their receipt', 'The link to the register is broken.', lost),
    ...issue(
      'alloc-waiting',
      'check',
      'allocations',
      'Allocations at risk of not arriving',
      `Open for ${WAITING_DAYS} days or more, with no matching receipt.`,
      waiting,
    ),
  ];
}
