import { CAREOFF_CATALOG, RECEIPT_BOOKS, RECEIPTS_PER_BOOK } from './catalog';
import { getTodayISO, last10Digits, toDisplayDate, toISODate } from './format';
import { formatMaterials, parseMaterials } from './requirements';
import type { CatalogItem, Receipt, ReceiptWithBalance } from './types';

export const RECEIPT_MODES = ['Cash', 'Online', 'Cheque', 'Annadhanam', 'Pooja Items'] as const;

export function normalizeReceipts(list: unknown, catalog: readonly CatalogItem[]): Receipt[] {
  if (!Array.isArray(list)) return [];
  return list.map((r: Record<string, unknown>, idx) => ({
    serialNo: Number(r.serialNo) || idx + 1,
    receiptNo: String(r.receiptNo || '').trim(),
    date: toISODate(r.date) || getTodayISO(),
    donorName: String(r.donorName || '').trim(),
    careOf: String(r.careOf || '').trim(),
    address: String(r.address || '').trim(),
    reference: String(r.reference || '').trim(),
    phoneNo: last10Digits(r.phoneNo),
    mode: String(r.mode || 'Cash'),
    amount: Number(r.amount) || 0,
    materials: Array.isArray(r.materials) ? r.materials : parseMaterials(catalog, r.materials),
  }));
}

export function withRunningBalance(receipts: readonly Receipt[]): ReceiptWithBalance[] {
  let running = 0;
  return receipts.map(r => ({ ...r, runningValue: (running += r.amount) }));
}

/** A React key that stays unique even if the sheet holds the same serial twice. */
export const receiptKey = (r: Receipt): string => `${r.serialNo}/${r.receiptNo}/${r.donorName}`;

export const maxSerial = (receipts: readonly Receipt[]): number => receipts.reduce((max, r) => Math.max(max, r.serialNo || 0), 0);

/** Receipt numbers are book leaf numbers: "042", "42" and " 42 " are the same receipt. */
export function normalizeReceiptNo(value: unknown): string {
  const v = String(value ?? '')
    .trim()
    .toLowerCase();
  return /^\d+$/.test(v) ? String(parseInt(v, 10)) : v.replace(/\s+/g, ' ');
}

export function findDuplicateReceiptNo(receipts: readonly Receipt[], receiptNo: string, editSerial: number | null): Receipt | null {
  const key = normalizeReceiptNo(receiptNo);
  if (!key) return null;
  return receipts.find(r => r.serialNo !== editSerial && normalizeReceiptNo(r.receiptNo) === key) ?? null;
}

export function getBookNumber(receiptNo: string): number | null {
  const n = parseInt(String(receiptNo || '').replace(/\D/g, ''), 10);
  return n >= 1 && n <= RECEIPT_BOOKS.length * RECEIPTS_PER_BOOK ? Math.ceil(n / RECEIPTS_PER_BOOK) : null;
}

/** Each filter holds the picked values; an empty array means "All". */
export interface ReceiptFilters {
  modes: string[];
  careoffs: string[];
  books: string[];
  dates: string[];
}

export const NO_FILTERS: ReceiptFilters = { modes: [], careoffs: [], books: [], dates: [] };

export const hasFilters = (f: ReceiptFilters): boolean => Object.values(f).some((v: string[]) => v.length > 0);

export interface FilterOption {
  value: string;
  label: string;
}

const unique = (values: readonly string[]): string[] => Array.from(new Set(values.filter(Boolean)));

export function filterOptions(receipts: readonly Receipt[]): Record<keyof ReceiptFilters, FilterOption[]> {
  const same = (v: string) => ({ value: v, label: v });
  return {
    modes: unique([...RECEIPT_MODES, ...receipts.map(r => r.mode)]).map(same),
    careoffs: unique([...CAREOFF_CATALOG, ...receipts.map(r => r.careOf)]).map(same),
    books: RECEIPT_BOOKS.map(b => ({ value: String(b.bookNo), label: b.label })),
    dates: unique(receipts.map(r => r.date))
      .sort()
      .reverse()
      .map(d => ({ value: d, label: toDisplayDate(d) })),
  };
}

export function matchesFilters(r: Receipt, f: ReceiptFilters): boolean {
  const ok = (picked: string[], value: string) => picked.length === 0 || picked.includes(value);
  return ok(f.modes, r.mode) && ok(f.careoffs, r.careOf) && ok(f.dates, r.date) && ok(f.books, String(getBookNumber(r.receiptNo)));
}

export function matchesReceiptQuery(r: Receipt, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [r.serialNo, r.receiptNo, toDisplayDate(r.date), r.donorName, r.careOf, r.address, r.reference, r.phoneNo, r.mode, formatMaterials(r.materials)]
    .join(' ')
    .toLowerCase()
    .includes(q);
}

export function receiptsToTSV(rows: readonly ReceiptWithBalance[]): string {
  return rows
    .map(r =>
      [
        r.serialNo,
        r.receiptNo,
        toDisplayDate(r.date),
        r.donorName,
        r.careOf,
        r.address,
        r.reference,
        r.phoneNo,
        r.mode,
        r.amount,
        formatMaterials(r.materials),
        r.runningValue,
      ].join('\t'),
    )
    .join('\n');
}

export function modeBadgeClasses(mode: string): string {
  switch (mode) {
    case 'Cash':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Online':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Cheque':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Annadhanam':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Pooja Items':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
