import { getTodayISO, last10Digits, round2, toISODate } from './format';
import { catalogItemFor, computeProgress, formatMaterials, parseMaterials } from './requirements';
import type { Allocation, AllocationStatus, CatalogItem, Coverage, Material, Receipt } from './types';

type Catalog = readonly CatalogItem[];

export const ALLOC_HEADERS = [
  'Allocation ID',
  'Date',
  'Donor',
  'Care Of',
  'Phone',
  'Materials',
  'Status',
  'Receipt No',
  'Receipt Serial',
  'Notes',
  'Updated At',
] as const;

export const ALLOC_STATUSES: readonly AllocationStatus[] = ['Pledged', 'Converted', 'Cancelled'];

/** The sheet keeps "Pledged" as the stored status; the app shows it as "Allocated". */
export const allocStatusLabel = (s: string): string => (s === 'Pledged' ? 'Allocated' : s);

export function newAllocationId(): string {
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase().padEnd(3, '0');
  return `AL-${Date.now().toString(36).toUpperCase()}${rand}`;
}

export function normalizeAllocation(a: Partial<Record<keyof Allocation, unknown>>, catalog: Catalog): Allocation {
  const materials = (Array.isArray(a.materials) ? a.materials : parseMaterials(catalog, a.materials)) as Partial<Material>[];
  return {
    id: String(a.id || '').trim(),
    date: toISODate(a.date) || getTodayISO(),
    donorName: String(a.donorName || '').trim(),
    careOf: String(a.careOf || '').trim(),
    phoneNo: last10Digits(a.phoneNo),
    materials: materials
      .map(m => ({
        itemId: Number(m.itemId) || null,
        name: String(m.name || '').trim(),
        qty: round2(m.qty),
        unit: String(m.unit || '').trim() || 'nos',
      }))
      .filter(m => m.name && m.qty > 0),
    status: ALLOC_STATUSES.find(s => s === a.status) ?? 'Pledged',
    receiptNo: String(a.receiptNo || '').trim(),
    receiptSerial: parseInt(String(a.receiptSerial ?? ''), 10) || null,
    notes: String(a.notes || '').trim(),
    updatedAt: String(a.updatedAt || '').trim(),
  };
}

/** Returns null when the rows are not from the Allocations tab. */
export function parseAllocationRows(rows: readonly (readonly unknown[])[], catalog: Catalog): Allocation[] | null {
  // The shared-link reader sometimes returns the header as the first data row.
  const headIdx = rows.slice(0, 2).findIndex(r => /allocation/i.test(String(r[0] || '')));
  if (headIdx === -1) return null;
  const head = rows[headIdx]!.map(h =>
    String(h || '')
      .trim()
      .toLowerCase(),
  );
  const col = new Map(
    ALLOC_HEADERS.map((h, fallback) => {
      const i = head.indexOf(h.toLowerCase());
      return [h, i >= 0 ? i : fallback] as const;
    }),
  );
  const seen = new Set<string>();
  return rows.slice(headIdx + 1).flatMap(r => {
    const cell = (h: (typeof ALLOC_HEADERS)[number]) => String(r[col.get(h)!] ?? '').trim();
    const id = cell('Allocation ID');
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [
      normalizeAllocation(
        {
          id,
          date: cell('Date'),
          donorName: cell('Donor'),
          careOf: cell('Care Of'),
          phoneNo: cell('Phone'),
          materials: cell('Materials'),
          status: cell('Status'),
          receiptNo: cell('Receipt No'),
          receiptSerial: cell('Receipt Serial'),
          notes: cell('Notes'),
          updatedAt: cell('Updated At'),
        },
        catalog,
      ),
    ];
  });
}

const GRAMS = ['g', 'gm', 'gram'];
const KILOS = ['kg', 'kilo'];
const LITRES = ['l', 'ltr', 'litre', 'liter'];
const unitKey = (u: string) =>
  String(u || '')
    .toLowerCase()
    .replace(/s$/, '');

/** Quantity in the catalog item's unit (g<->kg, ml<->ltr). */
export function qtyInItemUnit(m: Material, item: CatalogItem): number {
  const from = unitKey(m.unit);
  const to = unitKey(item.unit);
  const qty = Number(m.qty) || 0;
  if ((GRAMS.includes(from) && KILOS.includes(to)) || (from === 'ml' && LITRES.includes(to))) return qty / 1000;
  if ((KILOS.includes(from) && GRAMS.includes(to)) || (LITRES.includes(from) && to === 'ml')) return qty * 1000;
  return qty;
}

/** Required vs received vs promised, optionally leaving out the allocation being edited. */
export function computeCoverage(catalog: Catalog, receipts: readonly Receipt[], allocations: readonly Allocation[], excludeId = ''): Coverage[] {
  const pledged = new Map<number, { qty: number; donors: number }>();
  for (const a of allocations) {
    if (a.status !== 'Pledged' || a.id === excludeId) continue;
    for (const m of a.materials) {
      const item = catalogItemFor(catalog, m);
      if (!item) continue;
      const prev = pledged.get(item.id) ?? { qty: 0, donors: 0 };
      pledged.set(item.id, { qty: round2(prev.qty + qtyInItemUnit(m, item)), donors: prev.donors + 1 });
    }
  }
  return computeProgress(catalog, receipts).map(p => {
    const { qty, donors } = pledged.get(p.id) ?? { qty: 0, donors: 0 };
    return { ...p, pledged: qty, pledgeCount: donors, free: round2(p.pending - qty) };
  });
}

/**
 * Annadhanam grocery items (dals, rice, oil, spices, jaggery...).
 * A "Category" column in the Requirements tab wins; otherwise this name list decides.
 */
const PROVISION_ITEM_NAMES = new Set(
  [
    'Turmeric Powder',
    'Raw Rice (Pacharisi)',
    'Idli Rice',
    'Toor Dal',
    'Chana Dal',
    'Whole Urad Dal',
    'Moong Dal',
    'Cashew Nuts',
    'Mustard Seeds',
    'Black Pepper',
    'Cumin Seeds',
    'Fenugreek',
    'LG Asafoetida (Block)',
    'LG Asafoetida (Powder)',
    'Dry Red Chilli',
    'Coriander Seeds',
    'New Tamarind',
    'Old Tamarind',
    'White Sesame Seeds',
    'Crystal Salt (Rock Salt)',
    'Tata Table Salt',
    'Paagu Jaggery',
    'Sugar',
    'Gingelly Oil (Sesame Oil)',
    'Coconut Oil',
    'Refined Cooking Oil',
    'Vanaspati Dalda',
    'Tutti Frutti',
    'Cooking Soda (Aappam Soda)',
    'Lemon Kesari Powder',
    'Cardamom',
    'Raisins (Dry Grapes)',
    'Tea Powder',
    'Bombay Rava (Sooji)',
    'Maida Flour',
    'Roasted Gram',
    'Samba Wheat',
    'Wheat Flour (Atta)',
    'Hill Garlic',
    'Fennel Seeds (Sombu)',
    'Green Peas (Dried)',
    'White Chickpeas (Kabuli Chana)',
    'Chilli Powder',
    'Orange Red Food Color',
    'Green Food Color',
    'Appalam (Papad)',
    'Manathakkali Vathal',
    'Dry Ginger Powder (Sukku)',
    'Rusk Crumbs / Powder',
    'Coconut Milk',
    'Coriander Powder',
    'Ghee',
    'Poppy Seeds / Kasakasa (Extra)',
    'Pickle',
    'Sundal Dal / Chana',
    'Sambar Powder',
    'Rasam Powder',
    'Bru coffee',
  ].map(n => n.toLowerCase()),
);

export function isProvision(item: CatalogItem): boolean {
  if (item.category) return /provision|grocer|maligai|மளிகை/i.test(item.category);
  return PROVISION_ITEM_NAMES.has(item.en.trim().toLowerCase());
}

const isGrams = (unit: string) => ['g', 'gm', 'gram'].includes(unitKey(unit));

/** The sheet's rate is per kg for gm items, per litre for ml items, otherwise per the item's own unit. */
export function rateUnit(item: CatalogItem): string {
  if (isGrams(item.unit)) return 'kg';
  return unitKey(item.unit) === 'ml' ? 'ltr' : item.unit;
}

export function valueOf(item: CatalogItem, qty: number): number {
  const rate = Number(item.rate);
  if (!(rate > 0) || !(qty > 0)) return 0;
  const factor = isGrams(item.unit) || unitKey(item.unit) === 'ml' ? 1 / 1000 : 1;
  return Math.round(qty * factor * rate);
}

export interface ValueTotals {
  pledged: number;
  open: number;
  needed: number;
  noRate: number;
}

export function valueTotals(rows: readonly Coverage[]): ValueTotals {
  return rows.reduce<ValueTotals>(
    (t, c) => ({
      pledged: t.pledged + valueOf(c, c.pledged),
      open: t.open + valueOf(c, Math.max(0, c.free)),
      needed: t.needed + valueOf(c, c.pending),
      noRate: t.noRate + (Number(c.rate) > 0 ? 0 : 1),
    }),
    { pledged: 0, open: 0, needed: 0, noRate: 0 },
  );
}

export type CoverageMode = 'pledged' | 'all';

export interface CoverageSummary {
  rows: Coverage[];
  allocated: number;
  over: number;
  unallocated: number;
}

/** Rows and counts for "Allocated vs still needed" (provisions only), in item order. */
export function summarizeCoverage(coverage: readonly Coverage[], mode: CoverageMode): CoverageSummary {
  const provisions = coverage.filter(isProvision);
  const allocated = provisions.filter(c => c.pledged > 0);
  return {
    rows: (mode === 'all' ? provisions.filter(c => c.pending > 0 || c.pledged > 0) : allocated).sort((x, y) => x.id - y.id),
    allocated: allocated.length,
    over: allocated.filter(c => c.free < 0).length,
    unallocated: provisions.filter(c => c.pending > 0 && c.pledged === 0).length,
  };
}

export function filterAllocations(allocations: readonly Allocation[], status: AllocationStatus | 'All', query: string): Allocation[] {
  const q = query.trim().toLowerCase();
  return allocations
    .filter(a => status === 'All' || a.status === status)
    .filter(a => !q || `${a.donorName} ${a.careOf} ${a.phoneNo} ${a.receiptNo} ${a.notes} ${formatMaterials(a.materials)}`.toLowerCase().includes(q))
    .sort((x, y) => y.date.localeCompare(x.date) || y.updatedAt.localeCompare(x.updatedAt));
}

/** "Toor Dal 5/20 kg" for each item that came in below what was promised. */
export function shortDeliveries(allocation: Allocation, receipt: Receipt, catalog: Catalog): string[] {
  const keyOf = (m: Material) => catalogItemFor(catalog, m)?.id ?? m.name;
  const got = new Map<number | string, number>();
  for (const m of receipt.materials) got.set(keyOf(m), (got.get(keyOf(m)) ?? 0) + m.qty);
  return allocation.materials.flatMap(m => {
    const have = round2(got.get(keyOf(m)));
    return have < m.qty ? [`${m.name} ${have}/${m.qty} ${m.unit}`] : [];
  });
}
