import { CAREOFF_CATALOG, RECEIPT_BOOKS, type ReceiptBook } from './catalog';
import { formatINR } from './format';
import { getBookNumber, RECEIPT_MODES } from './receipts';
import { computeProgress } from './requirements';
import type { CatalogItem, Receipt, RequirementProgress } from './types';

export interface GroupTotals {
  count: number;
  cash: number;
  online: number;
  cheque: number;
  /** Material lines, not quantities. */
  items: number;
  total: number;
}

export function sumGroup(list: readonly Receipt[]): GroupTotals {
  const t: GroupTotals = { count: list.length, cash: 0, online: 0, cheque: 0, items: 0, total: 0 };
  for (const r of list) {
    t.total += r.amount;
    t.items += r.materials.length;
    if (r.mode === 'Cash') t.cash += r.amount;
    else if (r.mode === 'Online') t.online += r.amount;
    else if (r.mode === 'Cheque') t.cheque += r.amount;
  }
  return t;
}

export const percentOf = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export interface CareoffRow extends GroupTotals {
  name: string;
}
export interface BookRow extends ReceiptBook, GroupTotals {
  careoffs: string;
}

const UNASSIGNED = 'Direct / Unassigned';
const groupBy = <K>(list: readonly Receipt[], key: (r: Receipt) => K): Map<K, Receipt[]> => {
  const map = new Map<K, Receipt[]>();
  for (const r of list) {
    const k = key(r);
    const bucket = map.get(k);
    if (bucket) bucket.push(r);
    else map.set(k, [r]);
  }
  return map;
};

/** One row per careoff in catalog order, including those with no receipts. */
export function careoffRows(list: readonly Receipt[]): CareoffRow[] {
  const groups = groupBy(list, r => r.careOf || UNASSIGNED);
  return Array.from(new Set([...CAREOFF_CATALOG, ...groups.keys()])).map(name => ({ name, ...sumGroup(groups.get(name) ?? []) }));
}

export function bookRows(list: readonly Receipt[]): BookRow[] {
  const groups = groupBy(list, r => getBookNumber(r.receiptNo));
  return RECEIPT_BOOKS.map(b => {
    const rows = groups.get(b.bookNo) ?? [];
    return { ...b, ...sumGroup(rows), careoffs: Array.from(new Set(rows.map(r => r.careOf).filter(Boolean))).join(', ') };
  });
}

export interface DashboardData {
  totals: GroupTotals;
  monetaryCount: number;
  cashCount: number;
  materialReceipts: number;
  avgGift: number;
  progress: RequirementProgress[];
  fulfilled: number;
  partial: number;
  modes: { mode: string; count: number; total: number }[];
  topDonors: Receipt[];
  careoffs: CareoffRow[];
  books: BookRow[];
  days: { date: string; count: number; total: number }[];
  /** Every material line, latest receipt first. */
  materialLog: { item: string; donor: string; date: string }[];
}

/** Largest collections first; careoffs without receipts only when asked for. */
export const rankCareoffs = (rows: readonly CareoffRow[], includeEmpty: boolean): CareoffRow[] =>
  rows.filter(r => includeEmpty || r.count > 0).sort((a, b) => b.total - a.total || b.count - a.count);

export function computeDashboard(list: readonly Receipt[], catalog: readonly CatalogItem[]): DashboardData {
  const totals = sumGroup(list);
  const monetary = list.filter(r => r.amount > 0);
  const progress = computeProgress(catalog, list);
  return {
    totals,
    monetaryCount: monetary.length,
    cashCount: monetary.filter(r => r.mode === 'Cash').length,
    materialReceipts: list.filter(r => r.materials.length > 0).length,
    avgGift: monetary.length ? Math.round(totals.total / monetary.length) : 0,
    progress,
    fulfilled: progress.filter(p => p.status === 'FULFILLED').length,
    partial: progress.filter(p => p.status === 'PARTIAL').length,
    modes: RECEIPT_MODES.map(mode => {
      const g = sumGroup(list.filter(r => r.mode === mode));
      return { mode, count: g.count, total: g.total };
    }),
    topDonors: monetary.sort((a, b) => b.amount - a.amount).slice(0, 5),
    careoffs: careoffRows(list),
    books: bookRows(list),
    days: Array.from(
      groupBy(list, r => r.date || 'Undated'),
      ([date, rows]) => ({ date, count: rows.length, total: sumGroup(rows).total }),
    ).sort((a, b) => b.date.localeCompare(a.date)),
    materialLog: list.flatMap(r => r.materials.map(m => ({ item: `${m.name} - ${m.qty} ${m.unit}`, donor: r.donorName, date: r.date }))).reverse(),
  };
}

export function summaryText(list: readonly Receipt[]): string {
  const t = sumGroup(list);
  return [
    'Sri Ayyappa Swami Seva Sangam — Receipts 2026 Summary',
    `Total Receipts: ${t.count}`,
    `Total Collection: ${formatINR(t.total)}`,
    `Cash: ${formatINR(t.cash)} | Online: ${formatINR(t.online)} | Cheque: ${formatINR(t.cheque)}`,
  ].join('\n');
}

export function careoffPivotTSV(list: readonly Receipt[]): string {
  return [
    'Careoff\tCash\tOnline\tCheque\tMaterials\tReceipts\tTotal',
    ...careoffRows(list).map(r => [r.name, r.cash, r.online, r.cheque, r.items, r.count, r.total].join('\t')),
  ].join('\n');
}

export function bookwiseTSV(list: readonly Receipt[]): string {
  return [
    'Book #\tRange\tUsed\tCareoffs\tCash\tOnline\tCheque\tMaterials\tTotal',
    ...bookRows(list).map(b => [`Book ${b.bookNo}`, b.rangeLabel, b.count, b.careoffs, b.cash, b.online, b.cheque, b.items, b.total].join('\t')),
  ].join('\n');
}

/** Formulas to paste into the sheet's Dashboard tab at A1. */
export function dashboardFormulasTSV(tab: string): string {
  const modeCells = (mode: string, row: number) => [mode, `=COUNTIF(${tab}!I2:I,"${mode}")`, `=SUMIF(${tab}!I2:I,"${mode}",${tab}!J2:J)`, `=F${row}/$B$3`];
  const rows: string[][] = [
    ['Sri Ayyappa Swami Seva Sangam — Receipts 2026 Dashboard', '', '', '', '', '', ''],
    ['Metric', 'Formula / Value', '', 'Mode', 'Rows', 'Total Amount', 'Share'],
    ['Total Collection (₹)', `=SUM(${tab}!J2:J)`, '', ...modeCells('Cash', 3)],
    ['Total Receipts', `=COUNTA(${tab}!D2:D)`, '', ...modeCells('Online', 4)],
    ['Monetary Receipts', `=COUNTIF(${tab}!J2:J,">0")`, '', ...modeCells('Cheque', 5)],
    ['In-Kind Entries', `=COUNTA(${tab}!K2:K)`, '', ...modeCells('Annadhanam', 6)],
    ['', '', '', ...modeCells('Pooja Items', 7)],
    [],
    ['Careoff Performance Matrix', 'Cash (₹)', 'Online (₹)', 'Cheque (₹)', 'Material Rows', 'Total Receipts', 'Total Amount (₹)'],
  ];
  CAREOFF_CATALOG.forEach((c, idx) => {
    const cell = `A${10 + idx}`;
    const sumifs = (mode: string) => `=SUMIFS(${tab}!$J$2:$J,${tab}!$E$2:$E,${cell},${tab}!$I$2:$I,"${mode}")`;
    rows.push([
      c,
      sumifs('Cash'),
      sumifs('Online'),
      sumifs('Cheque'),
      `=COUNTIFS(${tab}!$E$2:$E,${cell},${tab}!$K$2:$K,"<>")`,
      `=COUNTIF(${tab}!$E$2:$E,${cell})`,
      `=SUMIF(${tab}!$E$2:$E,${cell},${tab}!$J$2:$J)`,
    ]);
  });
  return rows.map(r => r.join('\t')).join('\n');
}
