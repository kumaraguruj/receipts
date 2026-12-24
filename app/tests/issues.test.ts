import { describe, expect, it } from 'vitest';
import { normalizeAllocation } from '../src/domain/allocations';
import { BUILT_IN_CATALOG as catalog } from '../src/domain/catalog';
import { findingId, findIssues, riskiestBooks, splitDismissed, type HubInput } from '../src/domain/issues';
import { convertQty, notedItems, oneEditApart } from '../src/domain/issues/text';
import { normalizeReceipts } from '../src/domain/receipts';
import { parseRequirementRows } from '../src/domain/requirements';

type Row = Record<string, unknown>;
let serial = 0;
const cash = (receiptNo: number | string, more: Row = {}): Row => ({
  serialNo: ++serial,
  receiptNo: String(receiptNo),
  date: '2026-12-01',
  donorName: `Donor ${receiptNo}`,
  careOf: 'SD',
  mode: 'Cash',
  amount: 500,
  ...more,
});
const goods = (receiptNo: number, materials: string, more: Row = {}) => cash(receiptNo, { mode: 'Annadhanam', amount: 0, materials, ...more });
const pledge = (id: string, donorName: string, materials: string, more: Row = {}) =>
  normalizeAllocation({ id, donorName, materials, date: '2026-12-01', status: 'Pledged', ...more }, catalog);

const issuesOf = (rows: Row[], more: Partial<HubInput> = {}) =>
  findIssues({
    receipts: normalizeReceipts(rows, catalog),
    allocations: [],
    catalog,
    requirementsFromSheet: false,
    skippedRequirements: [],
    today: '2026-12-24',
    ...more,
  });
const find = (id: string, rows: Row[], more?: Partial<HubInput>) => issuesOf(rows, more).find(i => i.id === id)?.findings ?? [];

it('says nothing about clean records', () => {
  expect(issuesOf([cash(1), cash(2), goods(3, 'Toor Dal - 5 kg')])).toEqual([]);
});

describe('receipts', () => {
  it('finds the same number written two ways', () => {
    expect(find('dup-number', [cash('042'), cash('42'), cash(43)])).toHaveLength(2);
  });

  it('finds impossible fields', () => {
    const [f] = find('bad-field', [cash(1, { donorName: '', phoneNo: '12345', date: '2027-01-01' })]);
    expect(f!.detail).toMatch(/no donor name; phone 12345 is not.*; dated 01-01-2027, which is in the future/);
    expect(find('bad-field', [cash(1001)])).toHaveLength(1);
  });

  it('reads goods from the note and offers what is missing', () => {
    const [f] = find('goods-missing', [goods(1, '', { reference: '2kg ghee & boiled rice 5 kg' })]);
    expect(f!.patch!.materials).toMatchObject([{ name: 'Ghee', qty: 2, unit: 'kg' }]);
    expect(f!.suggestion).toMatch(/"boiled rice 5 kg" has no matching name/);
    const [g] = find('goods-missing', [goods(1, 'Ghee - 1 kg', { reference: 'Sugar 1.5 kg, ghee 1 kg' })]);
    expect(g!.patch!.materials!.map(m => `${m.name} ${m.qty}`)).toEqual(['Ghee 1', 'Sugar 1.5']);
  });

  it('does not turn litres into kilos', () => {
    const [f] = find('goods-missing', [goods(1, '', { reference: '5 ltr ghee' })]);
    expect(f!.patch).toBeUndefined();
    expect(f!.suggestion).toMatch(/Work out the quantity/);
  });

  it('leaves the note on a paid receipt alone', () => {
    expect(find('goods-missing', [cash(1, { reference: '2kg ghee' })])).toEqual([]);
  });

  it('suggests a date only when both neighbours agree', () => {
    const dates = (...d: string[]) => d.map((date, i) => cash(i + 1, { date }));
    expect(find('date-order', dates('2026-12-13', '2026-12-16', '2026-12-13'))[0]!.patch).toEqual({ date: '2026-12-13' });
    expect(find('date-order', dates('2026-12-13', '2026-12-08', '2026-12-14'))[0]!.patch).toBeUndefined();
    expect(find('date-order', dates('2026-12-13', '2026-12-14', '2026-12-13'))).toEqual([]);
    expect(find('date-order', dates('2026-12-14', '2026-06-01', '2026-07-09'))).toEqual([]);
  });

  it('lists skipped leaves and books, counting cancelled leaves as entered', () => {
    const rows = [1, 2, 4].map(n => cash(n)).concat(cash(3, { donorName: 'Cancelled', amount: 0 }), cash(101), cash(103));
    expect(find('missing-leaf', rows).map(f => f.title)).toEqual(['Book 3: No 102']);
    expect(find('skipped-book', rows).map(f => f.title)).toEqual(['Book 2 (051-100)']);
    expect(find('no-amount', rows)).toEqual([]);
  });

  it('accepts a double entry that the note explains', () => {
    const twice = (reference = '') => [cash(1, { donorName: 'Raja', reference }), cash(2, { donorName: 'raja.' })];
    expect(find('double-entry', twice())).toHaveLength(2);
    expect(find('double-entry', twice('two entries totally 1000'))).toEqual([]);
  });

  it('groups receipts that share a payment reference', () => {
    const rows = [cash(1, { reference: '123456789012' }), cash(2, { reference: 'UPI 123456789012' }), cash(3, { reference: 'Rpt 355' })];
    expect(find('shared-payment', rows)[0]!.detail).toMatch(/add up to ₹1,000/);
  });

  it('spots careoff misspellings but not distinct codes', () => {
    const rows = [...Array(6)].map((_, i) => cash(i + 1, { careOf: 'KSV' }));
    rows.push(cash(7, { careOf: 'KSR' }), cash(8, { careOf: 'KSX' }), cash(9, { careOf: 'K.S.V' }));
    expect(find('careoff-spelling', rows).map(f => f.patch!.careOf)).toEqual(['KSV', 'KSV']);
  });

  it('guesses a blank careoff from both neighbours', () => {
    const rows = [cash(1), cash(2, { careOf: '' }), cash(3), cash(4, { careOf: 'KSV' }), cash(5, { careOf: '' }), cash(6)];
    expect(find('careoff-blank', rows).map(f => f.patch?.careOf)).toEqual(['SD', undefined]);
  });
});

describe('allocations', () => {
  it('links by donor, or by an exact match of the goods', () => {
    const rows = [goods(1, 'Moong Dal - 25 kg', { donorName: 'Sundari Mohan' }), goods(2, 'Chana Dal - 20 kg', { donorName: 'Someone' })];
    const allocations = [pledge('A', 'Sundhari Kumar', 'Moong Dal - 30 kg'), pledge('B', 'Krishnan', 'Chana Dal - 20 kg')];
    const found = find('alloc-arrived', rows, { allocations });
    expect(found.map(f => [f.allocationId, f.link!.receiptNo])).toEqual([
      ['A', '1'],
      ['B', '2'],
    ]);
    expect(found[0]!.suggestion).toMatch(/quantities differ/);
    expect(found[1]!.suggestion).toMatch(/Possibly/);
  });

  it('uses each receipt once and skips small gifts and linked receipts', () => {
    const rows = [goods(1, 'Toor Dal - 10 kg', { donorName: 'Kumar' }), goods(2, 'Toor Dal - 1 kg', { donorName: 'Velmurugan' })];
    const allocations = [pledge('A', 'Kumar', 'Toor Dal - 10 kg'), pledge('B', 'Kumar', 'Toor Dal - 10 kg'), pledge('C', 'Velmurugam', 'Toor Dal - 10 kg')];
    expect(find('alloc-arrived', rows, { allocations })).toHaveLength(1);
    expect(find('alloc-waiting', rows, { allocations })).toHaveLength(2);
    const linked = [pledge('Z', 'Other', 'Toor Dal - 10 kg', { status: 'Converted', receiptNo: '01' }), ...allocations];
    expect(find('alloc-arrived', rows, { allocations: linked })).toEqual([]);
  });

  it('finds a conversion whose receipt is gone', () => {
    expect(find('alloc-lost', [cash(1)], { allocations: [pledge('A', 'X', 'Ghee - 1 kg', { status: 'Converted', receiptNo: '9' })] })).toHaveLength(1);
  });

  it('does not count arrived goods as still coming', () => {
    const need = catalog.find(c => c.en === 'Toor Dal')!.required;
    const rows = [goods(1, `Toor Dal - ${need} kg`, { donorName: 'Kumar' })];
    expect(find('req-over', rows, { allocations: [pledge('A', 'Kumar', `Toor Dal - ${need} kg`)] })).toEqual([]);
  });
});

it('reports requirement rows the app cannot use', () => {
  const { items, skipped } = parseRequirementRows([
    ['No', 'Tamil', 'Required 2026', '', '', 'Item (English)', 'Unit'],
    ['1', 'நெய்', '40', '', '', 'Ghee', 'kg'],
    ['1', '', '5', '', '', 'Sugar', 'kg'],
    ['', 'Karamani', '5'],
    ['', '', ''],
  ]);
  expect(items.map(i => i.en)).toEqual(['Ghee']);
  expect(skipped).toEqual([
    { row: 3, name: 'Sugar', reason: 'item number 1, which another row already uses' },
    { row: 4, name: 'Karamani', reason: 'no item number and no English name' },
  ]);
});

it('forgets "Not a problem" once the data changes', () => {
  const before = issuesOf([cash(1, { mode: 'Annadhanam' })]);
  const dismissed = [findingId(before[0]!, before[0]!.findings[0]!)];
  expect(splitDismissed(before, dismissed)).toMatchObject({ open: [], hidden: [{ id: 'mode' }] });
  serial--;
  const after = issuesOf([cash(1, { mode: 'Annadhanam', amount: 700 })]);
  expect(splitDismissed(after, dismissed).open).toHaveLength(1);
});

it('ranks books by the share of receipts with a problem', () => {
  const rows = [...Array(10)].map((_, i) => cash(i + 1, i < 2 ? { amount: 0 } : {}));
  expect(riskiestBooks(issuesOf(rows), normalizeReceipts(rows, catalog))).toEqual([{ bookNo: 1, entered: 10, flagged: 2, share: 0.2 }]);
});

it('reads quantities, units and near spellings', () => {
  expect(notedItems('1/2 ltr coconut oil + 250gram ghee', catalog).map(n => [n.item?.en, n.qty, n.unit])).toEqual([
    ['Coconut Oil', 0.5, 'ltr'],
    ['Ghee', 250, 'gm'],
  ]);
  expect([convertQty(500, 'gms', 'kg'), convertQty(1, 'ltr', 'kg'), convertQty(2, 'tin', 'tin')]).toEqual([0.5, null, 2]);
  expect([oneEditApart('nikkil', 'nikhil'), oneEditApart('ravi', 'rvai'), oneEditApart('ravi', 'raja')]).toEqual([true, true, false]);
});
