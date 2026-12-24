import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ADD_BUTTON, LABEL, QTY_INPUT, UNIT_BADGE } from '../../components/classes';
import { round2 } from '../../domain/format';
import { computeProgress, matchesItemQuery, selectableMaterials } from '../../domain/requirements';
import type { CatalogItem } from '../../domain/types';
import { focusField } from '../../lib/browser';
import { patchReceiptDraft, toast, useStore } from '../../state/store';

function ItemOption({ item, selected, highlighted, onPick }: { item: CatalogItem; selected: boolean; highlighted: boolean; onPick: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (highlighted) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);
  const tone = highlighted ? 'bg-brand-50 text-brand-900' : selected ? 'bg-amber-50/70 text-amber-950' : 'hover:bg-slate-50 text-slatex-900';
  return (
    <li
      ref={ref}
      id={`material-option-${item.id}`}
      role="option"
      aria-selected={selected}
      onClick={onPick}
      className={`px-3 py-2 cursor-pointer flex items-center justify-between gap-2 transition ${tone}`}
    >
      <div className="min-w-0">
        <span className="font-semibold">
          {item.id}. {item.en}
        </span>
        <span className="text-slate-500 ml-1">({item.ta})</span>
      </div>
      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0 tabular-nums">
        {item.required} {item.unit}
      </span>
    </li>
  );
}

/** Adds catalog items to the receipt being typed. */
export function MaterialPicker() {
  const catalog = useStore(s => s.catalog);
  const receipts = useStore(s => s.receipts);
  const fromSheet = useStore(s => s.requirementsFromSheet);
  const itemId = useStore(s => s.receiptDraft.itemId);
  const qty = useStore(s => s.receiptDraft.qty);
  const materials = useStore(s => s.receiptDraft.materials);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  const progress = useMemo(() => computeProgress(catalog, receipts), [catalog, receipts]);
  const pool = useMemo(() => selectableMaterials(catalog, fromSheet, progress), [catalog, fromSheet, progress]);
  const matches = useMemo(() => pool.filter(i => matchesItemQuery(i, query)), [pool, query]);
  const item = progress.find(p => p.id === itemId);

  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    search.current?.select();
    menu.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // it can open near the bottom of the page
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  function pick(id: number) {
    patchReceiptDraft({ itemId: id });
    setOpen(false);
    focusField('material-qty-input');
  }

  function onSearchKey(e: KeyboardEvent) {
    const n = matches.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (n) setHighlight((highlight + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const chosen = matches[highlight];
      if (chosen) pick(chosen.id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      focusField('material-dropdown-trigger');
    }
  }

  function add() {
    const amount = parseFloat(qty);
    if (!item || !(amount > 0)) {
      toast('Select an item and enter a valid quantity.', 'error');
      return;
    }
    const added = { itemId: item.id, name: item.en, qty: amount, unit: item.unit };
    patchReceiptDraft({
      qty: '',
      materials: materials.some(m => m.itemId === item.id)
        ? materials.map(m => (m.itemId === item.id ? { ...m, qty: round2(m.qty + amount) } : m))
        : [...materials, added],
    });
  }

  return (
    <div className="pt-2 border-t border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
        <label htmlFor="material-dropdown-trigger" className={LABEL}>
          Materials (Optional &mdash; Annadhanam / Pooja)
        </label>
        <span className="text-[11px] text-slate-400">
          {query.trim() ? `${matches.length} of ${pool.length} matching` : `${pool.length} ${fromSheet ? 'needed items' : 'items'}`}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div ref={box} className="relative w-full sm:flex-1 min-w-0">
          <button
            type="button"
            id="material-dropdown-trigger"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => {
              setHighlight(0);
              setOpen(!open);
            }}
            className="w-full min-h-[42px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-slate-400 text-xs sm:text-sm text-left flex items-center justify-between gap-2 focus:outline-none focus:border-brand-700 focus:ring-3 focus:ring-brand-700/15 transition cursor-pointer"
          >
            <span className={`truncate ${item ? 'text-slatex-900 font-medium' : 'text-slate-500'}`}>
              {item
                ? `${item.id}. ${item.en} (${item.ta}) — ${item.required} ${item.unit}`
                : `Choose item (${pool.length} ${fromSheet ? 'needed' : 'catalog'})...`}
            </span>
            <svg
              className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {open && (
            <div ref={menu} className="absolute left-0 right-0 mt-1.5 z-40 bg-white rounded-xl border border-slate-300 shadow-xl overflow-hidden">
              <div className="p-2 bg-slate-50 border-b border-slate-200">
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-slate-400 pointer-events-none">
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 103.5 10.5a7.5 7.5 0 0013.15 6.15z" />
                    </svg>
                  </span>
                  <input
                    ref={search}
                    type="text"
                    id="material-item-search"
                    value={query}
                    onKeyDown={onSearchKey}
                    onChange={e => {
                      setQuery(e.target.value);
                      setHighlight(0);
                    }}
                    placeholder="Filter by English, Tamil, or #..."
                    autoComplete="off"
                    aria-label="Filter items"
                    role="combobox"
                    aria-expanded
                    aria-controls="material-dropdown-options"
                    aria-activedescendant={matches[highlight] && `material-option-${matches[highlight].id}`}
                    className="w-full min-h-[36px] pl-8 pr-7 py-1 rounded-lg bg-white border border-slate-300 text-xs sm:text-sm text-slatex-900 placeholder-slate-400 focus:outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/15"
                  />
                  {query && (
                    <button
                      type="button"
                      title="Clear filter"
                      onClick={() => {
                        setQuery('');
                        setHighlight(0);
                        search.current?.focus();
                      }}
                      className="absolute inset-y-0 right-0 pr-2 flex items-center text-slate-400 hover:text-slate-700 text-sm font-bold cursor-pointer"
                    >
                      &times;
                    </button>
                  )}
                </div>
              </div>
              <ul
                id="material-dropdown-options"
                role="listbox"
                aria-label="Items"
                className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs sm:text-sm"
              >
                {matches.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-400">No matching items found.</li>}
                {matches.map((m, i) => (
                  <ItemOption key={m.id} item={m} selected={m.id === itemId} highlighted={i === highlight} onPick={() => pick(m.id)} />
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
          <input
            type="number"
            id="material-qty-input"
            min="0.1"
            step="any"
            inputMode="decimal"
            placeholder="Qty"
            aria-label="Quantity"
            value={qty}
            onChange={e => patchReceiptDraft({ qty: e.target.value })}
            className={`${QTY_INPUT} text-xs sm:text-sm`}
          />
          <span className={UNIT_BADGE}>{item?.unit ?? 'unit'}</span>
          <button type="button" id="add-material-btn" onClick={add} className={ADD_BUTTON}>
            + Add
          </button>
        </div>
      </div>

      {item && (
        <div className="mt-1.5 px-2.5 py-1.5 rounded-md bg-amber-50/80 border border-amber-200/80 text-[11px] text-amber-900 flex items-center justify-between">
          <span>
            Required: {item.required} {item.unit} · Received: {item.received} · Pending: {item.pending} {item.unit}
          </span>
          <button
            type="button"
            onClick={() => patchReceiptDraft({ qty: String(item.pending > 0 ? item.pending : item.required) })}
            className="font-semibold text-amber-800 underline hover:text-amber-950 cursor-pointer"
          >
            Fill full qty
          </button>
        </div>
      )}

      <div id="selected-materials-list" className="mt-2.5 flex flex-wrap gap-1.5">
        {materials.map((m, i) => (
          <span
            key={`${m.name}-${i}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold"
          >
            <span>
              {m.name} &mdash; {m.qty} {m.unit}
            </span>
            <button
              type="button"
              aria-label={`Remove ${m.name}`}
              onClick={() => patchReceiptDraft({ materials: materials.filter((_, j) => j !== i) })}
              className="text-amber-700 hover:text-red-600 font-bold cursor-pointer"
            >
              &times;
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
