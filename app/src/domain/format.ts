export function formatINR(num: unknown): string {
  return '₹' + (Number(num) || 0).toLocaleString('en-IN');
}

export const round2 = (n: unknown): number => Math.round((Number(n) || 0) * 100) / 100;

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

export function escapeHTML(value: unknown): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const isISODate = (s: string): boolean => ISO_DATE.test(s);

export function toDisplayDate(isoDate: string): string {
  const s = String(isoDate || '').trim();
  return isISODate(s) ? s.split('-').reverse().join('-') : s;
}

/** Accepts ISO, dd-mm-yyyy, dd/mm/yyyy and gviz "Date(y,m,d)"; returns anything else unchanged. */
export function toISODate(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s || isISODate(s)) return s;
  const dmy = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2]!.padStart(2, '0')}-${dmy[1]!.padStart(2, '0')}`;
  const gviz = /^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)$/.exec(s);
  if (gviz) return `${gviz[1]}-${String(Number(gviz[2]) + 1).padStart(2, '0')}-${gviz[3]!.padStart(2, '0')}`;
  return s;
}

export function getTodayISO(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

/** Inserts the dashes while someone types a dd-mm-yyyy date. */
export function maskDateInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length > 4) return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
  if (digits.length > 2) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  return digits;
}

export function nowLabel(d = new Date()): string {
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${toDisplayDate(getTodayISO(d))} ${time}`;
}

export function cleanIndianMobile(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export const last10Digits = (raw: unknown): string =>
  String(raw || '')
    .replace(/\D/g, '')
    .slice(-10);
