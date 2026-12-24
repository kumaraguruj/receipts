import { expect, it } from 'vitest';
import { LISTS, pageOf, validPageSizes } from '../src/domain/paging';

it.each([
  [128, 25, 1, { page: 1, pages: 6, start: 0 }],
  [128, 25, 9, { page: 6, pages: 6, start: 125 }],
  [50, 25, 2, { page: 2, pages: 2, start: 25 }],
  [0, 25, 3, { page: 1, pages: 1, start: 0 }],
])('%i rows, %i a page, page %i', (total, size, page, expected) => expect(pageOf(total, size, page)).toEqual(expected));

it.each(['all-receipts', 'requirements', 'allocations'] as const)('%s offers 10 (default), 15, 25, 50 and 100 rows', id =>
  expect(LISTS[id].sizes).toEqual([10, 15, 25, 50, 100]));

it('ignores saved page sizes that are not on offer', () => {
  expect(validPageSizes({ 'all-receipts': 50, requirements: 7, other: 25 })).toEqual({ 'all-receipts': 50 });
  expect(validPageSizes(null)).toEqual({});
});
