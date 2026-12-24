import type { ListId } from '../domain/paging';
import { KEYS, readLocal, writeLocal } from '../lib/storage';
import { setState } from './store';

export interface ListPage {
  page: number;
  /** The filters this page belongs to. */
  resetKey: string;
}

/** null goes back to page 1. */
export const setListPage = (id: ListId, page: ListPage | null): void => setState(s => ({ listPages: { ...s.listPages, [id]: page ?? undefined } }));

export function setPageSize(id: ListId, size: number): void {
  setState(s => ({ pageSizes: { ...s.pageSizes, [id]: size } }));
  // If storage is blocked, the choice simply lasts for this visit.
  writeLocal(KEYS.pageSizes, { ...readLocal<Record<string, number>>(KEYS.pageSizes, {}), [id]: size });
}
