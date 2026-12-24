import { describe, expect, it } from 'vitest';
import { BUILT_IN_CATALOG as catalog } from '../src/domain/catalog';
import { normalizeReceipts } from '../src/domain/receipts';
import type { Receipt, ReceiptOp } from '../src/domain/types';
import { DEFAULT_COLUMNS, detectColumns } from '../src/sync/columns';
import { buildReceiptRow, mergeReceiptOp, overlayReceiptOps, parseReceiptRows } from '../src/sync/receiptRows';

const HEADER = ['Serial No', 'Receipt No', 'Date', 'Donor Name', 'Careoff', 'Address', 'Reference', 'Phone No', 'Mode', 'Amount', 'Materials', 'Running Value'];
const receipt = (serialNo: number, receiptNo: string, donorName = `Donor ${receiptNo}`): Receipt =>
  normalizeReceipts([{ serialNo, receiptNo, donorName, date: '2026-12-01', amount: 10 }], catalog)[0]!;
const upsert = (r: Receipt, isNew: boolean, ts: number): ReceiptOp => ({ type: 'upsert', serialNo: r.serialNo, record: r, isNew, ts });

describe('rows', () => {
  it('follows the header when columns are in another order', () => {
    const cols = detectColumns(['Amount', 'S.No', 'Donor Name', 'Receipt No', 'Date']);
    expect(cols).toMatchObject({ amount: 0, serialNo: 1, donorName: 2, receiptNo: 3, date: 4 });
    expect(parseReceiptRows([['Amount'], ['₹1,500', '7', 'Asha', '012', '01-12-2026']], cols, catalog)[0]).toMatchObject({
      serialNo: 7,
      receiptNo: '012',
      date: '2026-12-01',
      amount: 1500,
    });
  });

  it('writes text as text and dates as DATE()', () => {
    const row = buildReceiptRow(receipt(3, '042', '=HYPERLINK("x")'), DEFAULT_COLUMNS);
    expect(row.slice(0, 4)).toEqual([3, "'042", '=DATE(2026,12,1)', `'=HYPERLINK("x")`]);
    expect(row[11]).toBe('=SUM(OFFSET(J$2,0,0,ROW()-1,1))');
  });

  it('moves a phone number typed in Amount to Phone, and skips empty rows', () => {
    const rows = [HEADER, [1, '1', '01-12-2026', 'Asha', '', '', '', '', 'Cash', '9876543210'], ['', ''], [2]];
    expect(parseReceiptRows(rows, DEFAULT_COLUMNS, catalog)).toMatchObject([{ phoneNo: '9876543210', amount: 0 }]);
  });
});

describe('unsent changes over a fresh read', () => {
  const sheet = [receipt(1, '101'), receipt(2, '102')];
  const overlay = (...ops: ReceiptOp[]) => overlayReceiptOps(sheet, ops, catalog);

  it('keeps new, edited and deleted receipts', () => {
    const { receipts, moved } = overlay(upsert(receipt(3, '103'), true, 1), upsert(receipt(1, '101', 'Edited'), false, 2), {
      type: 'delete',
      serialNo: 2,
      ts: 3,
    });
    expect(receipts.map(r => [r.serialNo, r.donorName])).toEqual([
      [1, 'Edited'],
      [3, 'Donor 103'],
    ]);
    expect(moved).toEqual([]);
  });

  it('moves a new receipt off a serial that another device has used', () => {
    const { receipts, moved } = overlay(upsert(receipt(2, '555'), true, 9));
    expect(receipts.map(r => [r.serialNo, r.receiptNo])).toEqual([
      [1, '101'],
      [2, '102'],
      [3, '555'],
    ]);
    expect(moved).toEqual([{ from: 2, to: 3, ts: 9 }]);
  });

  it('does not duplicate a new receipt that already reached the sheet', () => {
    expect(overlay(upsert(receipt(2, '102'), true, 1)).receipts).toHaveLength(2);
  });
});

describe('merging changes to one receipt', () => {
  const create = upsert(receipt(3, '103'), true, 1);

  it('an edit of an unsent receipt is still a create', () => {
    expect(mergeReceiptOp([create], upsert(receipt(3, '103', 'Edited'), false, 2), null)).toMatchObject([{ isNew: true, ts: 2 }]);
  });

  it('once the create is being sent, an edit is an edit', () => {
    expect(mergeReceiptOp([create], upsert(receipt(3, '103', 'Edited'), false, 2), 1)).toMatchObject([{ isNew: false, ts: 2 }]);
  });

  it('deleting an unsent receipt leaves nothing to send, unless it is on its way', () => {
    const del: ReceiptOp = { type: 'delete', serialNo: 3, ts: 2 };
    expect(mergeReceiptOp([create], del, null)).toEqual([]);
    expect(mergeReceiptOp([create], del, 1)).toEqual([del]);
  });
});
