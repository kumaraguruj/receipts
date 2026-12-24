import { round2 } from './format';
import type { SkippedRequirement } from './issues/requirements';
import type { CatalogItem, Material, Receipt, RequirementProgress } from './types';

type Catalog = readonly CatalogItem[];

export function findRequirementByName(catalog: Catalog, name: string): CatalogItem | null {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  const q = trimmed.toLowerCase();
  return catalog.find(item => item.en.toLowerCase() === q || item.ta === trimmed || item.aliases.some(a => a.toLowerCase() === q)) ?? null;
}

/** Matches by name first: the sheet's item numbers can be renumbered, names stay. */
export function catalogItemFor(catalog: Catalog, m: Pick<Material, 'name' | 'itemId'>): CatalogItem | null {
  return findRequirementByName(catalog, m.name) ?? catalog.find(x => m.itemId != null && x.id === Number(m.itemId)) ?? null;
}

export function formatMaterials(materials: readonly Material[]): string {
  return materials.map(m => `${m.name} - ${m.qty} ${m.unit}`).join(', ');
}

export function parseMaterials(catalog: Catalog, raw: unknown): Material[] {
  const text = String(raw ?? '').trim();
  if (!text || /^\d+(\.\d+)?$/.test(text)) return [];
  return text.split(',').flatMap(part => {
    const match = /^(.+?)\s*-\s*([\d.]+)\s*(.*)$/.exec(part.trim());
    if (!match) return [];
    const name = match[1]!.trim();
    const item = findRequirementByName(catalog, name);
    return [{ itemId: item?.id ?? null, name: item?.en ?? name, qty: parseFloat(match[2]!) || 0, unit: (match[3] || 'nos').trim() }];
  });
}

export function computeProgress(catalog: Catalog, receipts: readonly Receipt[]): RequirementProgress[] {
  const received = new Map<number, number>();
  for (const r of receipts) {
    for (const m of r.materials) {
      const item = catalogItemFor(catalog, m);
      if (item) received.set(item.id, (received.get(item.id) ?? 0) + (Number(m.qty) || 0));
    }
  }
  return catalog.map(item => {
    const got = round2(received.get(item.id));
    return {
      ...item,
      received: got,
      pending: Math.max(0, round2(item.required - got)),
      status: got >= item.required && item.required > 0 ? 'FULFILLED' : got > 0 ? 'PARTIAL' : 'PENDING',
    };
  });
}

/** Items offered in the materials dropdown: with sheet data, only those still needed. */
export function selectableMaterials(catalog: Catalog, fromSheet: boolean, progress: readonly RequirementProgress[]): CatalogItem[] {
  if (!fromSheet) return [...catalog];
  // Receipts saved on this device since the last sheet read count immediately.
  const pending = new Map(progress.map(p => [p.id, p.pending]));
  return catalog.filter(item => (item.current ?? 0) > 0 && (pending.get(item.id) ?? 1) > 0);
}

export function matchesItemQuery(item: CatalogItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || `${item.id} ${item.en} ${item.ta} ${item.aliases.join(' ')}`.toLowerCase().includes(q);
}

function parseSheetNumber(v: unknown): number | null {
  const t = String(v ?? '').replace(/[,₹\s]/g, '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export interface RequirementRows {
  items: CatalogItem[];
  /** Rows that name an item but cannot be used, with their row number in the sheet. */
  skipped: SkippedRequirement[];
}

export function parseRequirementRows(rows: readonly (readonly unknown[])[]): RequirementRows {
  if (rows.length < 2) return { items: [], skipped: [] };
  const head = rows[0]!.map(h =>
    String(h || '')
      .trim()
      .toLowerCase(),
  );
  const find = (re: RegExp, fallback: number) => {
    const i = head.findIndex(h => re.test(h));
    return i >= 0 ? i : fallback;
  };
  const col = {
    required: find(/^required|^2026|^qty|quantity/, 2),
    en: find(/english/, 5),
    unit: find(/^unit$/, 6),
    aliases: find(/also called|alias/, 7),
    current: find(/current requirement|pending/, 9),
    category: find(/categor|type|section/, -1),
    rate: find(/rate|price/, -1),
  };
  const seen = new Set<number>();
  const skipped: SkippedRequirement[] = [];
  const items = rows.slice(1).flatMap((r, i) => {
    const text = (i: number) => String(r[i] ?? '').trim();
    const id = parseSheetNumber(r[0]);
    const en = text(col.en);
    if (!id || !en || seen.has(id)) {
      const name = en || text(1);
      const faults = [!id && 'no item number', !en && 'no English name', id && seen.has(id) && `item number ${id}, which another row already uses`];
      if (name) skipped.push({ row: i + 2, name, reason: faults.filter(Boolean).join(' and ') });
      return [];
    }
    seen.add(id);
    return [
      {
        id,
        en,
        ta: text(1),
        required: parseSheetNumber(r[col.required]) ?? 0,
        unit: text(col.unit) || 'nos',
        aliases: text(col.aliases)
          .split(',')
          .map(a => a.trim())
          .filter(Boolean),
        current: parseSheetNumber(r[col.current]),
        category: col.category >= 0 ? text(col.category) : '',
        rate: col.rate >= 0 ? parseSheetNumber(r[col.rate]) : null,
      },
    ];
  });
  return { items, skipped };
}
