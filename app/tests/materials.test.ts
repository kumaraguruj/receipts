import { expect, it } from 'vitest';
import { computeCoverage, normalizeAllocation, qtyInItemUnit, shortDeliveries } from '../src/domain/allocations';
import { BUILT_IN_CATALOG as catalog } from '../src/domain/catalog';
import { normalizeReceipts } from '../src/domain/receipts';
import { catalogItemFor, findRequirementByName, formatMaterials, parseMaterials } from '../src/domain/requirements';

const dal = findRequirementByName(catalog, 'Toor Dal')!;
const received = (qty: number) => normalizeReceipts([{ serialNo: 1, materials: `Toor Dal - ${qty} kg` }], catalog)[0]!;
const allocated = (id: string, qty: number, unit = 'kg') =>
  normalizeAllocation({ id, donorName: id, date: '2026-12-01', status: 'Pledged', materials: [{ itemId: dal.id, name: 'Toor Dal', qty, unit }] }, catalog);

it('materials survive the round trip through a sheet cell', () => {
  const text = 'Toor Dal - 5 kg, Something Else - 2.5 pkt';
  const parsed = parseMaterials(catalog, text);
  expect(parsed.map(m => m.itemId)).toEqual([dal.id, null]);
  expect(formatMaterials(parsed)).toBe(text);
  expect(parseMaterials(catalog, '1500')).toEqual([]);
});

it('matches an item by name when the sheet has been renumbered', () => {
  expect(catalogItemFor(catalog, { name: 'Toor Dal', itemId: 1 })?.id).toBe(dal.id);
});

it('converts grams to the unit of the item', () => {
  expect(qtyInItemUnit({ itemId: dal.id, name: dal.en, qty: 500, unit: 'gms' }, { ...dal, unit: 'kg' })).toBe(0.5);
});

it('coverage counts receipts and open allocations, leaving out the one being edited', () => {
  const list = [allocated('A', 10), allocated('B', 4)];
  const row = (exclude?: string) => computeCoverage(catalog, [received(5)], list, exclude).find(c => c.id === dal.id)!;
  expect(row()).toMatchObject({ received: 5, pledged: 14, pledgeCount: 2, free: dal.required - 19 });
  expect(row('A')).toMatchObject({ pledged: 4, pledgeCount: 1 });
});

it('reports what came in short', () => {
  expect(shortDeliveries(allocated('A', 10), received(4), catalog)).toEqual(['Toor Dal 4/10 kg']);
  expect(shortDeliveries(allocated('A', 10), received(10), catalog)).toEqual([]);
});
