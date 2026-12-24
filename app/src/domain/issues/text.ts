import { round2 } from '../format';
import { findRequirementByName } from '../requirements';
import type { CatalogItem, Material, Receipt } from '../types';

export const squash = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** Receipts struck out in the book are kept as rows that say so. */
export const isCancelled = (r: Receipt): boolean => /cancel/i.test(`${r.donorName} ${r.address} ${r.reference}`);

export const receiptLabel = (r: Receipt): string => `No ${r.receiptNo || '(blank)'} · ${r.donorName || 'no donor name'}`;

/** True when one letter was added, dropped, changed or swapped with its neighbour. */
export function oneEditApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [restA, restB] = [a.slice(i), b.slice(i)];
  if (a.length !== b.length) return a.length > b.length ? restA.slice(1) === restB : restA === restB.slice(1);
  return restA.slice(1) === restB.slice(1) || (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2));
}

const UNITS: Record<string, string> = {
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  g: 'gm',
  gm: 'gm',
  gms: 'gm',
  gram: 'gm',
  grams: 'gm',
  l: 'ltr',
  ltr: 'ltr',
  ltrs: 'ltr',
  lit: 'ltr',
  litre: 'ltr',
  litres: 'ltr',
  liter: 'ltr',
  liters: 'ltr',
  ml: 'ml',
  tin: 'tin',
  tins: 'tin',
  pkt: 'pkt',
  packet: 'pkt',
  packets: 'pkt',
  nos: 'nos',
};
const QTY = new RegExp(
  `(\\d+/\\d+|\\d+(?:\\.\\d+)?)\\s*(${Object.keys(UNITS)
    .sort((a, b) => b.length - a.length)
    .join('|')})(?![a-z])`,
  'i',
);

export interface NotedItem {
  text: string;
  qty: number;
  unit: string;
  /** Null when nothing in the Requirements list has this name. */
  item: CatalogItem | null;
}

/** Reads goods out of a free-text note, such as "2 kg chickpeas & 1 kg jaggery". */
export function notedItems(note: string, catalog: readonly CatalogItem[]): NotedItem[] {
  return note.split(/,|&|\+|\band\b/i).flatMap(part => {
    const found = QTY.exec(part);
    if (!found) return [];
    const [num, den] = found[1]!.split('/').map(Number) as [number, number?];
    const qty = round2(den ? num / den : num);
    const name = part
      .replace(found[0], ' ')
      .replace(/[^\p{L}\p{M}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!name || !(qty > 0)) return [];
    return [{ text: part.trim(), qty, unit: UNITS[found[2]!.toLowerCase()]!, item: findRequirementByName(catalog, name) }];
  });
}

const FAMILY: Record<string, [string, number]> = { kg: ['mass', 1000], gm: ['mass', 1], ltr: ['volume', 1000], ml: ['volume', 1] };

/** The quantity in the item's unit, or null when the units do not measure the same thing (litres of ghee, kept in kg). */
export function convertQty(qty: number, from: string, to: string): number | null {
  const unit = (u: string) => {
    const key = u.trim().toLowerCase();
    return UNITS[key] ?? key;
  };
  const [a, b] = [unit(from), unit(to)];
  if (a === b) return qty;
  const [x, y] = [FAMILY[a], FAMILY[b]];
  return x && y && x[0] === y[0] ? round2((qty * x[1]) / y[1]) : null;
}

export function toMaterial(n: NotedItem): Material | null {
  const qty = n.item && convertQty(n.qty, n.unit, n.item.unit);
  return n.item && qty ? { itemId: n.item.id, name: n.item.en, qty, unit: n.item.unit } : null;
}
