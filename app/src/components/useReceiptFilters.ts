import { useMemo } from 'react';
import { filterOptions, type FilterOption, type ReceiptFilters } from '../domain/receipts';
import { setState, useStore } from '../state/store';

type FilterKey = keyof ReceiptFilters;

export interface ReceiptFilterState {
  filters: ReceiptFilters;
  options: Record<FilterKey, FilterOption[]>;
  setFilter: (key: FilterKey, values: string[]) => void;
}

/** Picked values that no receipt has any more (a deleted date, a renamed careoff) are ignored. */
export function useReceiptFilters(slot: 'registerFilters' | 'dashFilters'): ReceiptFilterState {
  const receipts = useStore(s => s.receipts);
  const stored = useStore(s => s[slot]);
  const options = useMemo(() => filterOptions(receipts), [receipts]);
  const filters = useMemo(() => {
    const live = (key: FilterKey) => stored[key].filter(v => options[key].some(o => o.value === v));
    return { modes: live('modes'), careoffs: live('careoffs'), books: live('books'), dates: live('dates') };
  }, [stored, options]);
  const setFilter = (key: FilterKey, values: string[]) => setState({ [slot]: { ...filters, [key]: values } });
  return { filters, options, setFilter };
}
