import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { LISTS, pageOf, type ListId } from '../domain/paging';
import { setListPage, setPageSize } from '../state/paging';
import { useStore } from '../state/store';

export interface Paged<T> {
  id: ListId;
  /** The rows to draw. Totals, copy, print and PDF use the full list instead. */
  rows: readonly T[];
  page: number;
  pages: number;
  size: number;
  start: number;
  total: number;
  resetKey: string;
}

/**
 * Cuts a list into pages. A new resetKey (filters, search) goes back to page 1, while a list that
 * only changed, as after the 5-second sheet read, stays on its page or on the last one left.
 */
export function usePaged<T>(id: ListId, all: readonly T[], resetKey = ''): Paged<T> {
  const saved = useStore(s => s.listPages[id]);
  const size = useStore(s => s.pageSizes[id]) ?? LISTS[id].sizes[0];
  const stale = saved !== undefined && saved.resetKey !== resetKey;
  // Forget the old page, so returning to the earlier filter also starts at page 1.
  useEffect(() => {
    if (stale) setListPage(id, null);
  }, [id, stale]);
  const { page, pages, start } = pageOf(all.length, size, stale ? 1 : (saved?.page ?? 1));
  return { id, rows: all.slice(start, start + size), page, pages, size, start, total: all.length, resetKey };
}

type Target = 'first' | 'prev' | 'next' | 'last';

/** Place it directly after the element that holds the list: that is what it scrolls back to the top. */
export function Pager({ paged }: { paged: Paged<unknown> }) {
  const { id, rows, page, pages, size, start, total, resetKey } = paged;
  const { label, sizes, compact } = LISTS[id];
  const nav = useRef<HTMLElement>(null);
  if (total <= sizes[0]) return null;

  /** Applies the change at once, then brings the top of the list into view below the sticky header. */
  function redraw(change: () => void) {
    flushSync(change);
    const box = nav.current?.previousElementSibling;
    if (!box) return;
    box.scrollTop = 0;
    const header = document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0;
    const top = box.getBoundingClientRect().top - header - 8;
    if (top < 0) window.scrollBy({ top, behavior: 'auto' });
  }

  function go(to: Target) {
    const target = { first: 1, prev: page - 1, next: page + 1, last: pages }[to];
    redraw(() => setListPage(id, { page: target, resetKey }));
    // A button that has just been disabled drops keyboard focus, so hand it to its opposite.
    const button = (t: Target) => nav.current?.querySelector<HTMLButtonElement>(`[data-page="${t}"]`);
    if (button(to)?.disabled) button(to === 'first' || to === 'prev' ? 'next' : 'prev')?.focus({ preventScroll: true });
  }

  const button = (to: Target, text: string, name: string) => (
    <button type="button" data-page={to} aria-label={name} disabled={to === 'first' || to === 'prev' ? page === 1 : page === pages} onClick={() => go(to)}>
      {text}
    </button>
  );

  return (
    <nav ref={nav} id={`pager-${id}`} className={`pg ${compact ? 'pg-compact' : ''}`} aria-label={`${label} pages`}>
      {!compact && (
        <div className="pg-info">
          <span className="pg-range">
            {start + 1}–{start + rows.length} of {total}
          </span>
          {sizes.length > 1 && (
            <label className="pg-size">
              Rows per page{' '}
              <select
                value={size}
                onChange={e => {
                  const next = Number(e.target.value);
                  // Keep the first visible row in view.
                  redraw(() => {
                    setPageSize(id, next);
                    setListPage(id, { page: Math.floor(start / next) + 1, resetKey });
                  });
                }}
              >
                {sizes.map(n => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <div className="pg-nav">
        {button('first', 'First', 'First page')}
        {button('prev', compact ? '‹' : 'Previous', 'Previous page')}
        <span className="pg-now" role="status">
          Page {page} of {pages}
        </span>
        {button('next', compact ? '›' : 'Next', 'Next page')}
        {button('last', 'Last', 'Last page')}
      </div>
    </nav>
  );
}
