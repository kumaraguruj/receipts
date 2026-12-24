import { normalizeAllocation } from '../domain/allocations';
import { INITIAL_RECEIPTS } from '../domain/catalog';
import type { SkippedRequirement } from '../domain/issues';
import { validPageSizes } from '../domain/paging';
import { normalizeReceipts } from '../domain/receipts';
import type { Allocation, AllocationOp, CatalogItem, Receipt, ReceiptOp, SheetConfig } from '../domain/types';
import { KEYS, readLocal, readLocalArray, removeKey, writeLocal } from '../lib/storage';
import { DEFAULT_CONFIG, getState, setState, toast } from './store';

function save(key: string, value: unknown): void {
  if (!writeLocal(key, value)) toast('This browser could not save the change. Its storage may be full or blocked.', 'error');
}

const sameJSON = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Skips the state update when nothing changed, so the 5-second read does not re-render the app. */
export function setReceipts(receipts: Receipt[]): void {
  if (sameJSON(receipts, getState().receipts)) return;
  setState({ receipts });
  save(KEYS.receipts, receipts);
}

export function setAllocations(allocations: Allocation[]): void {
  if (sameJSON(allocations, getState().allocations)) return;
  setState({ allocations });
  save(KEYS.allocations, allocations);
}

// Outboxes are always re-read from storage, because another tab may have changed them.
export const loadReceiptOutbox = (): ReceiptOp[] => readLocalArray<ReceiptOp>(KEYS.receiptOutbox);
export const loadAllocationOutbox = (): AllocationOp[] => readLocalArray<AllocationOp>(KEYS.allocationOutbox);

export function saveReceiptOutbox(ops: ReceiptOp[]): void {
  save(KEYS.receiptOutbox, ops);
  setState({ receiptOutbox: ops });
}

export function saveAllocationOutbox(ops: AllocationOp[]): void {
  save(KEYS.allocationOutbox, ops);
  setState({ allocationOutbox: ops });
}

export function setConfig(config: SheetConfig): void {
  save(KEYS.sheetConfig, config);
  setState({ config });
}

export function clearConfig(): void {
  removeKey('local', KEYS.sheetConfig);
  setState({ config: DEFAULT_CONFIG });
}

export function setSheetCatalog(items: CatalogItem[], skipped: SkippedRequirement[]): void {
  const { catalog, config, skippedRequirements } = getState();
  if (!sameJSON(skippedRequirements, skipped)) setState({ skippedRequirements: skipped });
  if (!sameJSON(catalog, items)) setState({ catalog: items });
  setState({ requirementsFromSheet: true });
  writeLocal(KEYS.requirements, { spreadsheetId: config.spreadsheetId, items, at: Date.now() });
}

export function setHubDismissed(ids: string[]): void {
  save(KEYS.hubDismissed, ids);
  setState({ hubDismissed: ids });
}

export function loadPersisted(): void {
  const config = { ...DEFAULT_CONFIG, ...readLocal<Partial<SheetConfig>>(KEYS.sheetConfig, {}) };
  const cached = readLocal<{ spreadsheetId?: string; items?: CatalogItem[] } | null>(KEYS.requirements, null);
  if (cached?.items?.length && cached.spreadsheetId && cached.spreadsheetId === config.spreadsheetId) {
    const catalog = cached.items.map(i => ({ ...i, aliases: Array.isArray(i.aliases) ? i.aliases : [] }));
    setState({ catalog, requirementsFromSheet: true });
  }
  const { catalog } = getState();
  const saved = readLocalArray<unknown>(KEYS.receipts);
  setState({
    config,
    pageSizes: validPageSizes(readLocal<unknown>(KEYS.pageSizes, null)),
    hubDismissed: readLocalArray<string>(KEYS.hubDismissed),
    receiptOutbox: loadReceiptOutbox(),
    allocationOutbox: loadAllocationOutbox(),
    allocations: readLocalArray<Record<string, unknown>>(KEYS.allocations)
      .map(a => normalizeAllocation(a, catalog))
      .filter(a => a.id),
  });
  if (saved.length > 0) setState({ receipts: normalizeReceipts(saved, catalog) });
  else setReceipts(normalizeReceipts(INITIAL_RECEIPTS, catalog));
}
