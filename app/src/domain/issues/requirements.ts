import { isProvision } from '../allocations';
import type { CatalogItem, Coverage } from '../types';
import { issue, type Issue } from './types';

export interface SkippedRequirement {
  row: number;
  name: string;
  reason: string;
}

const EXCESS = 1.25;

export function requirementIssues(
  coverage: readonly Coverage[],
  catalog: readonly CatalogItem[],
  fromSheet: boolean,
  skipped: readonly SkippedRequirement[],
): Issue[] {
  const seen = new Map<string, CatalogItem>();
  const clashes = catalog.flatMap(item =>
    [...new Set([item.en, ...item.aliases].map(n => n.trim().toLowerCase()).filter(Boolean))].flatMap(name => {
      const first = seen.get(name);
      if (!first) seen.set(name, item);
      return first
        ? [
            {
              key: `${name}|${first.en}|${item.en}`,
              title: `"${name}"`,
              detail: `Names both ${first.en} and ${item.en}. The app always counts it as ${first.en}.`,
            },
          ]
        : [];
    }),
  );
  const over = coverage
    .filter(c => c.required > 0 && c.received + c.pledged > c.required * EXCESS)
    .map(c => ({
      key: `${c.id}|${c.received}|${c.pledged}|${c.required}`,
      title: c.en,
      detail: `Needed ${c.required} ${c.unit}. Received ${c.received}${c.pledged > 0 ? `, and ${c.pledged} more allocated` : ''}.`,
      suggestion: 'Ask new donors for another item, or check for a quantity entered wrongly.',
    }));
  return [
    ...issue(
      'req-skipped',
      'fix',
      'requirements',
      'Requirements rows the app cannot read',
      'These items are in the sheet but nowhere in the app: they cannot be picked on a receipt or shown as needed.',
      skipped.map(s => ({ key: `${s.name}|${s.reason}`, title: s.name, detail: `Row ${s.row} of the Requirements tab has ${s.reason}.` })),
    ),
    ...issue('req-alias', 'fix', 'requirements', 'One name for two items', 'A gift written with this name may be counted under the wrong item.', clashes),
    ...issue(
      'req-quantity',
      'check',
      'requirements',
      'Items with no quantity set',
      'They never show as needed, so nobody is asked for them.',
      (fromSheet ? catalog : [])
        .filter(c => !(c.required > 0))
        .map(c => ({ key: `${c.id}|${c.en}`, title: c.en, detail: `Required quantity is blank or 0 ${c.unit}.` })),
    ),
    ...issue(
      'req-over',
      'watch',
      'requirements',
      'More than needed is coming in',
      `Received and allocated together pass the need by more than ${Math.round((EXCESS - 1) * 100)}%.`,
      over,
    ),
    ...issue(
      'req-rate',
      'watch',
      'requirements',
      'Needed provisions with no rate',
      'Their value is left out of the allocation totals, so the money still needed is understated.',
      (fromSheet ? coverage : [])
        .filter(c => c.pending > 0 && !(Number(c.rate) > 0) && isProvision(c))
        .map(c => ({ key: c.en, title: c.en, detail: `${c.pending} ${c.unit} still needed.` })),
    ),
  ];
}
