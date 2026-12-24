export type ListId =
  'all-receipts' | 'requirements' | 'allocations' | 'alloc-coverage' | 'dash-careoff' | 'dash-daily' | 'dash-materials' | 'dash-pivot' | 'dash-books';

interface ListSpec {
  label: string;
  /** Choices for rows per page; the first is the default. */
  sizes: readonly [number, ...number[]];
  /** Small lists show only the buttons. */
  compact?: boolean;
}

const ROW_CHOICES = [10, 15, 25, 50, 100] as const;

/** The ids are also the keys under which page sizes are saved. */
export const LISTS: Record<ListId, ListSpec> = {
  'all-receipts': { label: 'All receipts', sizes: ROW_CHOICES },
  requirements: { label: 'Requirements', sizes: ROW_CHOICES },
  allocations: { label: 'Allocations', sizes: ROW_CHOICES },
  'alloc-coverage': { label: 'Allocated vs still needed', sizes: [10] },
  'dash-careoff': { label: 'Careoff performance', sizes: [10], compact: true },
  'dash-daily': { label: 'Date-wise collections', sizes: [5], compact: true },
  'dash-materials': { label: 'Received materials', sizes: [5], compact: true },
  'dash-pivot': { label: 'Pivot matrix', sizes: [10], compact: true },
  'dash-books': { label: 'Receipt books', sizes: [10], compact: true },
};

export function pageOf(total: number, size: number, wanted: number): { page: number; pages: number; start: number } {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, wanted), pages);
  return { page, pages, start: (page - 1) * size };
}

/** Drops saved sizes that are not among a list's choices. */
export function validPageSizes(saved: unknown): Partial<Record<ListId, number>> {
  const sizes = (saved ?? {}) as Record<string, unknown>;
  return Object.fromEntries((Object.keys(LISTS) as ListId[]).filter(id => LISTS[id].sizes.includes(Number(sizes[id]))).map(id => [id, Number(sizes[id])]));
}
