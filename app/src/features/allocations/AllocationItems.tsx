import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ADD_BUTTON, INPUT, LABEL, QTY_INPUT, UNIT_BADGE } from '../../components/classes';
import { qtyInItemUnit } from '../../domain/allocations';
import { round2 } from '../../domain/format';
import { catalogItemFor, matchesItemQuery } from '../../domain/requirements';
import type { CatalogItem, Coverage, Material } from '../../domain/types';
import { focusField } from '../../lib/browser';
import { getState, patchAllocationDraft, toast, useStore } from '../../state/store';

const MAX_RESULTS = 40;

const draftQty = (catalog: readonly CatalogItem[], materials: readonly Material[], item: CatalogItem): number =>
  round2(materials.reduce((sum, m) => (catalogItemFor(catalog, m)?.id === item.id ? sum + qtyInItemUnit(m, item) : sum), 0));

/** Moves the picked item and quantity into the allocation's list. */
export function addDraftItem(): void {
  const { catalog, allocationDraft: d } = getState();
  const item = catalog.find(c => c.id === d.itemId);
  const qty = round2(parseFloat(d.qty));
  if (!item || !(qty > 0)) {
    toast('Choose an item and enter a quantity.', 'error');
    focusField(item ? 'alloc-qty' : 'alloc-item-search');
    return;
  }
  const same = (m: Material) => catalogItemFor(catalog, m)?.id === item.id && m.unit === item.unit;
  const materials = d.materials.some(same)
    ? d.materials.map(m => (same(m) ? { ...m, qty: round2(m.qty + qty) } : m))
    : [...d.materials, { itemId: item.id, name: item.en, qty, unit: item.unit }];
  patchAllocationDraft({ materials, qty: '', itemId: null, search: '' });
}

function Result({ item, highlighted, onPick }: { item: Coverage; highlighted: boolean; onPick: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);
  return (
    <li
      ref={ref}
      id={`alloc-option-${item.id}`}
      role="option"
      aria-selected={highlighted}
      onMouseDown={e => e.preventDefault()}
      onClick={onPick}
      className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-2 ${highlighted ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
    >
      <div className="min-w-0">
        <span className="font-semibold text-slatex-900">
          {item.id}. {item.en}
        </span>
        <span className="text-slate-500 ml-1">{item.ta}</span>
      </div>
      <span
        title="Still open: needed minus received minus allocated"
        className={`shrink-0 px-2 py-0.5 rounded border font-mono text-[11px] font-semibold tabular-nums ${item.free > 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}
      >
        {Math.max(0, item.free)} {item.unit} open
      </span>
    </li>
  );
}

export function AllocationItems({ coverage }: { coverage: readonly Coverage[] }) {
  const catalog = useStore(s => s.catalog);
  const { search, itemId, qty, materials } = useStore(s => s.allocationDraft);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const results = useMemo(
    () =>
      coverage
        .filter(c => matchesItemQuery(c, search))
        .sort((a, b) => Number(b.free > 0) - Number(a.free > 0) || a.id - b.id)
        .slice(0, MAX_RESULTS),
    [coverage, search],
  );

  const picked = coverage.find(c => c.id === itemId);
  const openQty = (c: Coverage) => Math.max(0, round2(c.free - draftQty(catalog, materials, c)));
  const over = picked ? round2((parseFloat(qty) || 0) - openQty(picked)) : 0;
  const tooMuch = parseFloat(qty) > 0 && over > 0;

  function pick(c: Coverage) {
    const left = openQty(c);
    patchAllocationDraft({ itemId: c.id, search: `${c.id}. ${c.en}`, qty: qty || (left > 0 ? String(left) : '') });
    setOpen(false);
    focusField('alloc-qty');
  }

  function add() {
    addDraftItem();
    if (getState().allocationDraft.itemId === null && picked) focusField('alloc-item-search');
  }

  function onSearchKey(e: KeyboardEvent) {
    const n = results.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (n) setHighlight((highlight + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[highlight];
      if (chosen) pick(chosen);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor="alloc-item-search" className={LABEL}>
          Materials promised <span className="text-red-600">*</span>
        </label>
        <span className="text-[11px] text-slate-400">from {catalog.length} requirements</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <div
          ref={box}
          className="relative w-full sm:flex-1 min-w-0"
          onBlur={e => {
            if (!box.current?.contains(e.relatedTarget)) setOpen(false);
          }}
        >
          <input
            type="text"
            id="alloc-item-search"
            placeholder="Search English, Tamil or #..."
            autoComplete="off"
            value={search}
            role="combobox"
            aria-expanded={open}
            aria-controls="alloc-item-results"
            aria-autocomplete="list"
            aria-activedescendant={open && results[highlight] ? `alloc-option-${results[highlight].id}` : undefined}
            onChange={e => {
              patchAllocationDraft({ search: e.target.value, itemId: null });
              setHighlight(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onSearchKey}
            className={INPUT}
          />
          {open && (
            <ul
              id="alloc-item-results"
              role="listbox"
              aria-label="Items"
              className="absolute left-0 right-0 mt-1.5 z-40 max-h-64 overflow-y-auto bg-white rounded-xl border border-slate-300 shadow-xl divide-y divide-slate-100 text-xs sm:text-sm"
            >
              {results.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-400">No matching items.</li>}
              {results.map((c, i) => (
                <Result key={c.id} item={c} highlighted={i === highlight} onPick={() => pick(c)} />
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
          <input
            type="number"
            id="alloc-qty"
            min="0.1"
            step="any"
            inputMode="decimal"
            placeholder="Qty"
            aria-label="Quantity"
            value={qty}
            onChange={e => patchAllocationDraft({ qty: e.target.value })}
            onFocus={e => e.target.select()}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            className={`${QTY_INPUT} text-sm`}
          />
          <span className={UNIT_BADGE}>{picked?.unit ?? 'unit'}</span>
          <button type="button" onClick={add} className={ADD_BUTTON}>
            + Add
          </button>
        </div>
      </div>

      {picked && (
        <div
          id="alloc-item-hint"
          aria-live="polite"
          className={`mt-1.5 px-2.5 py-1.5 rounded-md border text-[11px] ${tooMuch ? 'bg-red-50 border-red-200 text-red-900' : 'bg-brand-50 border-brand-200 text-brand-900'}`}
        >
          Need {picked.required} · received {picked.received} · allocated by others {picked.pledged} · open {openQty(picked)} {picked.unit}
          {tooMuch && (
            <span className="block font-semibold text-red-700">
              This is {over} {picked.unit} more than still needed.
            </span>
          )}
        </div>
      )}

      <div id="alloc-draft-list" className="mt-2.5 flex flex-wrap gap-1.5">
        {materials.map((m, i) => {
          const item = catalogItemFor(catalog, m);
          const cov = item && coverage.find(c => c.id === item.id);
          const extra = cov ? round2(qtyInItemUnit(m, cov) - Math.max(0, cov.free)) : 0;
          return (
            <span
              key={`${m.name}-${i}`}
              title={extra > 0 ? `${extra} ${m.unit} more than still needed` : undefined}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${extra > 0 ? 'bg-red-50 text-red-900 border-red-200' : 'bg-amber-50 text-amber-900 border-amber-200'}`}
            >
              <span>
                {m.name} &mdash; {m.qty} {m.unit}
                {extra > 0 && ` (+${extra} over)`}
              </span>
              <button
                type="button"
                aria-label={`Remove ${m.name}`}
                onClick={() => patchAllocationDraft({ materials: materials.filter((_, j) => j !== i) })}
                className="hover:text-red-600 font-bold cursor-pointer"
              >
                &times;
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}
