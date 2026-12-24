import { ALLOC_HEADERS, normalizeAllocation, parseAllocationRows } from '../domain/allocations';
import { toDisplayDate } from '../domain/format';
import { formatMaterials } from '../domain/requirements';
import type { Allocation, AllocationOp } from '../domain/types';
import { loadAllocationOutbox, saveAllocationOutbox, setAllocations } from '../state/persist';
import { getState } from '../state/store';
import { canWrite, errorMessage, reportFailure } from './connection';
import { appendRow, asText, batchUpdate, deleteRow, findSheetId, readColumn, readRange, readSharedTab, writeRange } from './sheetsApi';
import { WriteQueue, type FlushResult } from './writeQueue';

export const ALLOC_TAB = 'Allocations';
const IDLE_PULL_MS = 30_000;

const queue = new WriteQueue('allocations');
let tabReady = false;
let lastPullAt = 0;

export function resetAllocationSession(): void {
  tabReady = false;
  lastPullAt = 0;
}

/** A newer change to the same allocation replaces an older unsent one. */
export function queueAllocationOp(op: { type: 'upsert'; id: string; record: Allocation } | { type: 'delete'; id: string }): void {
  const entry: AllocationOp = { ...op, ts: Date.now() + Math.random(), attempts: 0, lastError: '' };
  const ops = loadAllocationOutbox();
  const exists = ops.some(o => o.id === op.id);
  saveAllocationOutbox(exists ? ops.map(o => (o.id === op.id ? entry : o)) : [...ops, entry]);
  queue.markChanged();
}

export function overlayAllocationOps(list: readonly Allocation[], ops: readonly AllocationOp[]): Allocation[] {
  return ops.reduce<Allocation[]>(
    (out, op) => {
      if (op.type === 'delete') return out.filter(a => a.id !== op.id);
      const record = normalizeAllocation(op.record, getState().catalog);
      return out.some(a => a.id === op.id) ? out.map(a => (a.id === op.id ? record : a)) : [...out, record];
    },
    [...list],
  );
}

/** Creates the Allocations tab with its header the first time something is written. */
async function ensureTab(): Promise<void> {
  if (tabReady) return;
  if ((await findSheetId(ALLOC_TAB)) === null) {
    try {
      await batchUpdate([{ addSheet: { properties: { title: ALLOC_TAB, gridProperties: { frozenRowCount: 1 } } } }]);
    } catch (err) {
      if (!/already exists/i.test(errorMessage(err))) throw err; // another device just made it
    }
  }
  if (!(await readRange(ALLOC_TAB, 'A1:K1'))[0]?.length) await writeRange(ALLOC_TAB, 'A1:K1', [ALLOC_HEADERS], 'RAW');
  tabReady = true;
}

const buildRow = (a: Allocation) => [
  asText(a.id),
  asText(toDisplayDate(a.date)),
  asText(a.donorName),
  asText(a.careOf),
  asText(a.phoneNo),
  asText(formatMaterials(a.materials)),
  asText(a.status),
  asText(a.receiptNo),
  a.receiptSerial || '',
  asText(a.notes),
  asText(a.updatedAt),
];

async function executeOp(op: AllocationOp): Promise<void> {
  await ensureTab();
  const ids = await readColumn(ALLOC_TAB, 'A');
  const row = ids.findIndex((v, i) => i > 0 && String(v).trim() === op.id) + 1;
  if (op.type === 'delete') {
    const sheetId = row ? await findSheetId(ALLOC_TAB) : null;
    if (sheetId !== null) await deleteRow(sheetId, row);
    return;
  }
  const values = buildRow(normalizeAllocation(op.record, getState().catalog));
  if (row) await writeRange(ALLOC_TAB, `A${row}:K${row}`, [values]);
  else await appendRow(ALLOC_TAB, 'K', values);
}

/** Writes queued allocation changes in order; stops at the first failure. */
export function flushAllocations(): Promise<FlushResult<string>> {
  return queue.run(async () => {
    const written: string[] = [];
    if (!canWrite()) return { ok: false, written, pending: loadAllocationOutbox().length, error: 'Not signed in to Google Sheets' };
    for (let op = loadAllocationOutbox()[0]; op; op = loadAllocationOutbox()[0]) {
      const { ts, id } = op;
      try {
        await executeOp(op);
        written.push(id);
        saveAllocationOutbox(loadAllocationOutbox().filter(o => o.ts !== ts));
      } catch (err) {
        const error = errorMessage(err);
        saveAllocationOutbox(loadAllocationOutbox().map(o => (o.ts === ts ? { ...o, attempts: o.attempts + 1, lastError: error } : o)));
        queue.backOff();
        reportFailure(err, true);
        return { ok: false, written, pending: loadAllocationOutbox().length, error };
      }
    }
    queue.retryNow();
    return { ok: true, written, pending: 0, error: '' };
  });
}

export const retryAllocationsNow = (): void => queue.retryNow();

async function pullAllocations(force: boolean): Promise<void> {
  const { config, token, tab, catalog } = getState();
  const interval = tab === 'allocations' ? 0 : IDLE_PULL_MS;
  if (queue.busy || (!force && Date.now() - lastPullAt < interval)) return;
  lastPullAt = Date.now();
  const overlapped = queue.watchForWrites();
  try {
    const rows = token ? await readRange(ALLOC_TAB, 'A1:K') : await readSharedTab(config.spreadsheetId, ALLOC_TAB);
    const parsed = parseAllocationRows(rows, catalog);
    if (parsed && !overlapped()) setAllocations(overlayAllocationOps(parsed, loadAllocationOutbox()));
  } catch {
    // The tab may not exist yet. Keep what this device has and never break receipt sync.
  }
}

/** Runs with every receipts read: writes waiting changes, then reads the tab. */
export async function syncAllocations(force = false): Promise<void> {
  if (canWrite() && loadAllocationOutbox().length > 0 && (force || queue.retryDue)) await flushAllocations();
  await pullAllocations(force);
}
