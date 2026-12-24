import { maxSerial } from '../domain/receipts';
import type { Receipt, ReceiptOp } from '../domain/types';
import { loadReceiptOutbox, saveReceiptOutbox, setReceipts } from '../state/persist';
import { getState, setState, toast } from '../state/store';
import { syncAllocations } from './allocationSync';
import { DEFAULT_COLUMNS, detectColumns, type ColumnMap } from './columns';
import { canRead, canWrite, errorMessage, reportFailure, reportSuccess } from './connection';
import { buildReceiptRow, lastColumn, mergeReceiptOp, overlayReceiptOps, parseReceiptRows, runningFormula, sameReceiptNo } from './receiptRows';
import { pullRequirements } from './requirementSync';
import { appendRow, batchUpdate, colLetter, deleteRow, findSheetId, readColumn, readRange, readSharedTab, writeRange, type SheetRow } from './sheetsApi';
import { WriteQueue, type FlushResult } from './writeQueue';

export interface WrittenOp {
  type: ReceiptOp['type'];
  from: number;
  serialNo: number;
}

const queue = new WriteQueue('receipts');
let columns: ColumnMap = DEFAULT_COLUMNS;
let inFlightTs: number | null = null;
let runningFormulasEnsured = false;
let hasPulled = false;
let pulling: Promise<boolean> | null = null;
let cachedSheet: { key: string; id: number } | null = null;

const receiptsTab = () => getState().config.sheetName || 'Receipts';

/** Forget what was learned about the previous sheet or sign-in. */
export function resetSheetSession(): void {
  columns = DEFAULT_COLUMNS;
  runningFormulasEnsured = false;
  hasPulled = false;
  cachedSheet = null;
}

// ---------------------------------------------------------------- outbox

/** Queues a change for the sheet. It stays queued, signed in or not, until the sheet has it. */
export function queueReceiptOp(op: { type: 'upsert'; record: Receipt; isNew: boolean } | { type: 'delete'; serialNo: number }): void {
  const meta = { ts: Date.now() + Math.random(), attempts: 0, lastError: '' };
  const entry: ReceiptOp = op.type === 'upsert' ? { ...op, ...meta, serialNo: op.record.serialNo } : { ...op, ...meta };
  saveReceiptOutbox(mergeReceiptOp(loadReceiptOutbox(), entry, inFlightTs));
  queue.markChanged();
}

function renumber(from: number, to: number, ts?: number): void {
  saveReceiptOutbox(
    loadReceiptOutbox().map(o => {
      if (o.serialNo !== from || (ts !== undefined && o.ts !== ts)) return o;
      return o.type === 'upsert' ? { ...o, serialNo: to, record: { ...o.record, serialNo: to } } : { ...o, serialNo: to };
    }),
  );
  setReceipts(getState().receipts.map(r => (r.serialNo === from ? { ...r, serialNo: to } : r)));
  if (getState().receiptDraft.editSerial === from) setState(s => ({ receiptDraft: { ...s.receiptDraft, editSerial: to } }));
}

// ---------------------------------------------------------------- writes

async function sheetId(): Promise<number> {
  const tab = receiptsTab();
  const key = `${getState().config.spreadsheetId}/${tab}`;
  if (cachedSheet?.key === key) return cachedSheet.id;
  const id = await findSheetId(tab);
  if (id === null) throw new Error(`Tab "${tab}" not found in the spreadsheet.`);
  cachedSheet = { key, id };
  return id;
}

/** Serial numbers by sheet row: index 0 is row 1, the header. */
async function readSerials(): Promise<(number | null)[]> {
  const values = await readColumn(receiptsTab(), colLetter(columns.serialNo));
  return values.map((v, i) => (i === 0 ? null : parseInt(String(v), 10) || null));
}

const rowsWithSerial = (serials: readonly (number | null)[], serial: number): number[] => serials.flatMap((s, i) => (s === serial ? [i + 1] : []));

const highest = (serials: readonly (number | null)[]): number => serials.reduce<number>((max, s) => Math.max(max, s ?? 0), 0);

/** Early versions wrote balances as fixed numbers. Replaces them with formulas, once per session. */
async function ensureRunningFormulas(lastRow: number): Promise<void> {
  if (runningFormulasEnsured || lastRow < 2) return;
  const col = colLetter(columns.runningValue);
  await writeRange(
    receiptsTab(),
    `${col}2:${col}${lastRow}`,
    Array.from({ length: lastRow - 1 }, () => [runningFormula(columns)]),
  );
  runningFormulasEnsured = true;
}

/** Formats only the row just written, so other cells keep their own format. */
async function formatDateCell(row: number): Promise<void> {
  await batchUpdate([
    {
      repeatCell: {
        range: { sheetId: await sheetId(), startRowIndex: row - 1, endRowIndex: row, startColumnIndex: columns.date, endColumnIndex: columns.date + 1 },
        cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'dd-mm-yyyy' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
  ]);
}

/**
 * If the connection dropped after Google stored a new row but before it answered, the row is
 * already there. Finds it, so the retry updates it instead of adding a second copy.
 */
async function findAlreadyAppended(rows: readonly number[], record: Receipt): Promise<number | null> {
  const col = colLetter(columns.receiptNo);
  for (const row of rows) {
    const cell = (await readRange(receiptsTab(), `${col}${row}:${col}${row}`))[0]?.[0];
    if (sameReceiptNo(String(cell ?? ''), record.receiptNo)) return row;
  }
  return null;
}

/** Writes one change and returns the serial it ended up with, which can differ for a new row. */
async function executeOp(op: ReceiptOp): Promise<number> {
  const tab = receiptsTab();
  const serials = await readSerials();
  const sameSerial = rowsWithSerial(serials, op.serialNo);

  if (op.type === 'delete') {
    if (sameSerial[0]) await deleteRow(await sheetId(), sameSerial[0]);
    return op.serialNo;
  }

  await ensureRunningFormulas(serials.length);
  const lastCol = colLetter(lastColumn(columns));
  let record: Receipt = { ...op.record, serialNo: op.serialNo };

  const existing = op.isNew ? await findAlreadyAppended(sameSerial, record) : (sameSerial[0] ?? null);
  if (existing) {
    await writeRange(tab, `A${existing}:${lastCol}${existing}`, [buildReceiptRow(record, columns)]);
    await formatDateCell(existing);
    return record.serialNo;
  }

  // A new row, or an edited one that another device deleted. If another device has taken the
  // serial meanwhile, move to the next one free in the sheet right now.
  if (op.isNew && sameSerial.length > 0) {
    const next = Math.max(highest(serials), maxSerial(getState().receipts)) + 1;
    renumber(record.serialNo, next, op.ts);
    record = { ...record, serialNo: next };
  }

  const ourRow = await appendRow(tab, lastCol, buildReceiptRow(record, columns));
  if (!ourRow) return record.serialNo;

  // Two devices can append the same serial at the same moment: the lower row moves itself.
  const after = await readSerials();
  const twins = rowsWithSerial(after, record.serialNo);
  if (twins.length > 1 && twins[0] !== ourRow) {
    const next = highest(after) + 1;
    await writeRange(tab, `${colLetter(columns.serialNo)}${ourRow}`, [[next]]);
    renumber(record.serialNo, next);
    record = { ...record, serialNo: next };
  }
  await formatDateCell(ourRow);
  return record.serialNo;
}

async function readColumns(): Promise<void> {
  const header = (await readRange(receiptsTab(), 'A1:L1'))[0] ?? [];
  if (header.length === 0) throw new Error('Header row (row 1) is empty in the sheet tab; refusing to write without column names.');
  columns = detectColumns(header, columns);
}

/** Writes every queued change in order and stops at the first failure, so none is applied out of order. */
export function flushReceipts(): Promise<FlushResult<WrittenOp>> {
  return queue.run(async () => {
    const written: WrittenOp[] = [];
    const failed = (err: unknown) => {
      queue.backOff();
      reportFailure(err, true);
      return { ok: false, written, pending: loadReceiptOutbox().length, error: errorMessage(err) };
    };
    if (!canWrite()) return { ok: false, written, pending: loadReceiptOutbox().length, error: 'Not signed in to Google Sheets' };

    try {
      if (loadReceiptOutbox().length > 0) await readColumns();
    } catch (err) {
      return failed(err);
    }
    for (let op = loadReceiptOutbox()[0]; op; op = loadReceiptOutbox()[0]) {
      const { ts, type, serialNo } = op;
      inFlightTs = ts;
      try {
        const finalSerial = await executeOp(op);
        written.push({ type, from: serialNo, serialNo: finalSerial });
        saveReceiptOutbox(
          loadReceiptOutbox()
            .filter(o => o.ts !== ts)
            // A change queued while this row was being created now edits that row.
            .map(o => (o.type === 'upsert' && (o.serialNo === finalSerial || o.serialNo === serialNo) ? { ...o, isNew: false } : o)),
        );
      } catch (err) {
        saveReceiptOutbox(loadReceiptOutbox().map(o => (o.ts === ts ? { ...o, attempts: o.attempts + 1, lastError: errorMessage(err) } : o)));
        return failed(err);
      } finally {
        inFlightTs = null;
      }
    }
    queue.retryNow();
    if (written.length > 0) reportSuccess();
    return { ok: true, written, pending: 0, error: '' };
  });
}

export const receiptWritesBusy = (): boolean => queue.busy;
export const receiptRetryDue = (): boolean => queue.retryDue;
export const retryReceiptsNow = (): void => queue.retryNow();

// ---------------------------------------------------------------- reads

function applyRows(rows: readonly SheetRow[]): void {
  if (rows.length === 0) return;
  columns = detectColumns(rows[0]!, columns);
  const { catalog } = getState();
  const parsed = parseReceiptRows(rows, columns, catalog);
  // An empty first read never wipes what this device already has.
  if (parsed.length === 0 && !hasPulled) return;
  const { receipts, moved } = overlayReceiptOps(parsed, loadReceiptOutbox(), catalog);
  for (const m of moved) renumber(m.from, m.to, m.ts);
  setReceipts(receipts);
}

async function pull(silent: boolean): Promise<boolean> {
  const { config, token } = getState();
  const tab = receiptsTab();
  const overlapped = queue.watchForWrites();
  try {
    const rows = token ? await readRange(tab, 'A1:L') : await readSharedTab(config.spreadsheetId, tab);
    // A save or delete that started during this read makes these rows out of date.
    if (!overlapped()) {
      applyRows(rows);
      hasPulled = true;
      await pullRequirements(!silent);
      await syncAllocations(!silent);
    }
    reportSuccess();
    const { receipts } = getState();
    setState({ diagnostic: { message: `Connected! Loaded ${receipts.length} rows from "${tab}".`, type: 'success' } });
    if (!silent) toast(`Synced ${receipts.length} rows from ${token ? `Google Sheet (${tab})` : 'Shared Google Sheet'}!`);
    return true;
  } catch (err) {
    const message = errorMessage(err);
    if (getState().config.spreadsheetId) reportFailure(err, !silent);
    setState({ diagnostic: { message: `Could not read the Google Sheet: ${message}`, type: 'error' } });
    if (!silent) toast(`Read failed: ${message}`, 'error');
    return false;
  }
}

/** Reads the sheet; calls made while a read is under way share it. */
export function pullFromSheet(silent = false): Promise<boolean> {
  if (!canRead()) return Promise.resolve(false);
  pulling ??= pull(silent).finally(() => {
    pulling = null;
  });
  return pulling;
}
