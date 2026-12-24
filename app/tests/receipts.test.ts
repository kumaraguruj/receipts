import { describe, expect, it } from 'vitest';
import { BUILT_IN_CATALOG as catalog } from '../src/domain/catalog';
import { cleanIndianMobile, maskDateInput, toDisplayDate, toISODate } from '../src/domain/format';
import { findDuplicateReceiptNo, getBookNumber, matchesFilters, NO_FILTERS, normalizeReceipts, withRunningBalance } from '../src/domain/receipts';
import type { Receipt } from '../src/domain/types';

const receipt = (over: Partial<Receipt>): Receipt => normalizeReceipts([{ serialNo: 1, receiptNo: '1', date: '2026-12-01', ...over }], catalog)[0]!;

describe('dates', () => {
  it.each([
    ['2026-12-01', '2026-12-01'],
    ['1-12-2026', '2026-12-01'],
    ['01/12/2026', '2026-12-01'],
    ['Date(2026,11,1)', '2026-12-01'],
    ['soon', 'soon'],
  ])('reads %s as %s', (raw, iso) => expect(toISODate(raw)).toBe(iso));

  it('shows and masks day first', () => {
    expect(toDisplayDate('2026-12-01')).toBe('01-12-2026');
    expect(maskDateInput('01122026')).toBe('01-12-2026');
  });
});

it('keeps the 10 digits of an Indian mobile number', () => {
  expect(['+91 98765 43210', '098765 43210', '9876543210'].map(cleanIndianMobile)).toEqual(Array(3).fill('9876543210'));
});

describe('receipt numbers', () => {
  const list = [receipt({ serialNo: 4, receiptNo: '042' })];

  it('treats 42 and 042 as the same receipt, except the one being edited', () => {
    expect(findDuplicateReceiptNo(list, ' 42 ', null)?.serialNo).toBe(4);
    expect(findDuplicateReceiptNo(list, '42', 4)).toBeNull();
    expect(findDuplicateReceiptNo(list, '', null)).toBeNull();
  });

  it.each([
    ['1', 1],
    ['050', 1],
    ['051', 2],
    ['1000', 20],
    ['1001', null],
    ['', null],
  ])('puts receipt %s in book %s', (no, book) => expect(getBookNumber(no)).toBe(book));
});

it('filters match any picked value in each group, and all groups together', () => {
  const r = receipt({ receiptNo: '101', mode: 'Online' });
  expect(matchesFilters(r, NO_FILTERS)).toBe(true);
  expect(matchesFilters(r, { ...NO_FILTERS, modes: ['Cash', 'Online'], books: ['3'] })).toBe(true);
  expect(matchesFilters(r, { ...NO_FILTERS, modes: ['Online'], books: ['2'] })).toBe(false);
});

it('running balance adds up in list order', () => {
  expect(withRunningBalance([receipt({ amount: 100 }), receipt({ amount: 0 }), receipt({ amount: 50 })]).map(r => r.runningValue)).toEqual([100, 100, 150]);
});
