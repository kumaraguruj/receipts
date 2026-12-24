import { getTodayISO, last10Digits, toISODate } from '../domain/format';
import { maxSerial, normalizeReceiptNo, normalizeReceipts } from '../domain/receipts';
import { formatMaterials, parseMaterials } from '../domain/requirements';
import type { CatalogItem, Receipt, ReceiptOp } from '../domain/types';
import type { ColumnMap } from './columns';
import { asText, colLetter, type SheetRow } from './sheetsApi';

export function parseReceiptRows(rows: readonly SheetRow[], cols: ColumnMap, catalog: readonly CatalogItem[]): Receipt[] {
  return rows
    .slice(1)
    .filter(r => r.some(cell => String(cell || '').trim() !== ''))
    .map((row, idx) => {
      const text = (key: keyof ColumnMap) => String(row[cols[key]] ?? '').trim();
      let amount = parseFloat(text('amount').replace(/[₹,\s]/g, '')) || 0;
      let phoneNo = last10Digits(text('phoneNo'));
      // Older rows sometimes have the phone number typed in the Amount column.
      if (!phoneNo && amount >= 6_000_000_000 && amount <= 9_999_999_999) {
        phoneNo = String(Math.round(amount));
        amount = 0;
      }
      return {
        serialNo: parseInt(text('serialNo'), 10) || idx + 1,
        receiptNo: text('receiptNo'),
        date: toISODate(text('date')) || getTodayISO(),
        donorName: text('donorName'),
        careOf: text('careOf'),
        address: text('address'),
        reference: text('reference'),
        phoneNo,
        mode: text('mode') || 'Cash',
        amount,
        materials: parseMaterials(catalog, text('materials')),
      };
    })
    .filter(r => r.donorName || r.amount > 0 || r.materials.length > 0);
}

/** Row-relative, so writing or deleting one row keeps every balance correct. */
export const runningFormula = (cols: ColumnMap): string => `=SUM(OFFSET(${colLetter(cols.amount)}$2,0,0,ROW()-1,1))`;

/** The sheet's locale is en_US, so typed "01-12-2026" is read as 12 Jan. DATE() means the same everywhere. */
function dateCell(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toISODate(date));
  return m ? `=DATE(${Number(m[1])},${Number(m[2])},${Number(m[3])})` : asText(date);
}

export const lastColumn = (cols: ColumnMap): number => Math.max(11, ...Object.values(cols));

export function buildReceiptRow(r: Receipt, cols: ColumnMap): (string | number)[] {
  const row: (string | number)[] = new Array(lastColumn(cols) + 1).fill('');
  row[cols.serialNo] = r.serialNo;
  row[cols.receiptNo] = asText(r.receiptNo);
  row[cols.date] = dateCell(r.date);
  row[cols.donorName] = asText(r.donorName);
  row[cols.careOf] = asText(r.careOf);
  row[cols.address] = asText(r.address);
  row[cols.reference] = asText(r.reference);
  row[cols.phoneNo] = asText(r.phoneNo);
  row[cols.mode] = asText(r.mode);
  row[cols.amount] = Number(r.amount) || 0;
  row[cols.materials] = asText(formatMaterials(r.materials));
  row[cols.runningValue] = runningFormula(cols);
  return row;
}

export const sameReceiptNo = (a: string, b: string): boolean => {
  const key = normalizeReceiptNo(a);
  return key !== '' && key === normalizeReceiptNo(b);
};

/**
 * Lays unsent local changes over rows just read from the sheet, so a read never hides them.
 * A new receipt whose serial another device has used meanwhile moves to the next free serial;
 * those moves are returned so the queue can be updated too.
 */
export function overlayReceiptOps(
  sheetRows: readonly Receipt[],
  ops: readonly ReceiptOp[],
  catalog: readonly CatalogItem[],
): { receipts: Receipt[]; moved: { from: number; to: number; ts: number }[] } {
  let receipts = [...sheetRows];
  const moved: { from: number; to: number; ts: number }[] = [];
  for (const op of ops) {
    if (op.type === 'delete') {
      receipts = receipts.filter(r => r.serialNo !== op.serialNo);
      continue;
    }
    const record = normalizeReceipts([op.record], catalog)[0]!;
    const idx = receipts.findIndex(r => r.serialNo === op.serialNo);
    if (idx === -1) {
      receipts.push(record);
    } else if (!op.isNew || sameReceiptNo(receipts[idx]!.receiptNo, record.receiptNo)) {
      receipts[idx] = record;
    } else {
      const queued = ops.reduce((max, o) => Math.max(max, o.serialNo), 0);
      const to = Math.max(maxSerial(receipts), queued) + 1;
      moved.push({ from: op.serialNo, to, ts: op.ts });
      receipts.push({ ...record, serialNo: to });
    }
  }
  return { receipts, moved };
}

/**
 * Adds a change to the outbox. A newer change to the same serial replaces an older one, except
 * that a still-unsent new receipt stays a create.
 */
export function mergeReceiptOp(ops: readonly ReceiptOp[], op: ReceiptOp, inFlightTs: number | null): ReceiptOp[] {
  const idx = ops.findIndex(o => o.serialNo === op.serialNo);
  const prev = ops[idx];
  if (!prev) return [...ops, op];
  const prevUnsent = prev.type === 'upsert' && prev.isNew && prev.ts !== inFlightTs;
  if (op.type === 'delete') {
    // Never reached the sheet, so there is nothing to delete there.
    if (prevUnsent) return ops.filter((_, i) => i !== idx);
    return ops.map((o, i) => (i === idx ? op : o));
  }
  return ops.map((o, i) => (i === idx ? { ...op, isNew: prevUnsent } : o));
}
