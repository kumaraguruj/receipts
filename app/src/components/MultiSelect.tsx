import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FilterOption } from '../domain/receipts';

interface MultiSelectProps {
  id: string;
  /** Shown while nothing is picked, such as "All Modes". */
  allLabel: string;
  /** Plural used in "3 Modes". */
  noun: string;
  options: readonly FilterOption[];
  selected: readonly string[];
  onChange: (values: string[]) => void;
  searchable?: boolean;
  className?: string;
}

const isPhone = () => window.innerWidth < 640; // the list is a bottom sheet there (see index.css)

/** Checkbox filter. Nothing picked means "All". */
export function MultiSelect({ id, allLabel, noun, options, selected, onChange, searchable = false, className = '' }: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const title = allLabel.replace(/^All\s+(\d+\s+)?/, '').replace(/\s*\(.*\)$/, '');
  const picked = options.filter(o => selected.includes(o.value));
  const label = picked.length === 0 ? allLabel : picked.length === 1 ? picked[0]!.label : `${picked.length} ${noun}`;
  const q = query.trim().toLowerCase();
  const shown = options.filter(o => !q || o.label.toLowerCase().includes(q));

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const btn = button.current;
      const box = panel.current;
      if (!btn || !box || isPhone()) return;
      const r = btn.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = box;
      const below = r.bottom + 6;
      const above = r.top - height - 6;
      box.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`;
      box.style.top = `${below + height > window.innerHeight - 8 && above > 8 ? above : below}px`;
    };
    place();
    if (!isPhone()) panel.current?.querySelector('input')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter(v => v !== value) : [...selected, value]);

  return (
    <div id={id} className={`ms ${className} ${open ? 'ms-open' : ''} ${picked.length ? 'ms-active' : ''}`}>
      <button
        ref={button}
        type="button"
        className="ms-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={picked.length ? picked.map(o => o.label).join(', ') : allLabel}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="ms-label">{label}</span>
        {picked.length > 1 && <span className="ms-badge">{picked.length}</span>}
        <svg className="ms-chev" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
          />
        </svg>
      </button>
      {open &&
        createPortal(
          <>
            <div className="ms-backdrop" onClick={close} />
            <div ref={panel} id={panelId} className="ms-panel" role="dialog" aria-label={`${title} filter`}>
              <div className="ms-head">
                <span className="ms-title">{title}</span>
                <span className="ms-head-actions">
                  <button type="button" className="ms-link" onClick={() => onChange(Array.from(new Set([...selected, ...shown.map(o => o.value)])))}>
                    Select all
                  </button>
                  <button type="button" className="ms-link" onClick={() => onChange([])}>
                    Clear
                  </button>
                </span>
              </div>
              {searchable && (
                <input
                  type="search"
                  className="ms-search"
                  placeholder="Search..."
                  aria-label={`Search ${title}`}
                  autoComplete="off"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
              )}
              <div className="ms-list">
                {shown.map(o => {
                  const on = selected.includes(o.value);
                  return (
                    <label key={o.value} className={`ms-opt ${on ? 'ms-checked' : ''}`}>
                      <input type="checkbox" value={o.value} checked={on} onChange={() => toggle(o.value)} />
                      <span>{o.label}</span>
                    </label>
                  );
                })}
                {shown.length === 0 && <div className="ms-empty">{options.length ? 'No matches' : 'Nothing to filter yet'}</div>}
              </div>
              <div className="ms-foot">
                <button type="button" className="ms-done" onClick={close}>
                  Done
                </button>
              </div>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
