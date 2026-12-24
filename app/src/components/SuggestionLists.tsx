import { useMemo } from 'react';
import { CAREOFF_CATALOG } from '../domain/catalog';
import { useStore } from '../state/store';

/** Autocomplete lists shared by the receipt and allocation forms. */
export function SuggestionLists() {
  const receipts = useStore(s => s.receipts);
  const lists = useMemo(() => {
    const unique = (values: readonly string[]) => Array.from(new Set(values.filter(Boolean)));
    return {
      'donor-suggestions': unique(receipts.map(r => r.donorName)),
      'careoff-suggestions': unique([...CAREOFF_CATALOG, ...receipts.map(r => r.careOf)]),
      'address-suggestions': unique(receipts.map(r => r.address)),
      'reference-suggestions': unique(receipts.map(r => r.reference)),
    };
  }, [receipts]);
  return Object.entries(lists).map(([id, values]) => (
    <datalist key={id} id={id}>
      {values.map(v => (
        <option key={v} value={v} />
      ))}
    </datalist>
  ));
}
