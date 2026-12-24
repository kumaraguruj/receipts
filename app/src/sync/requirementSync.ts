import { parseRequirementRows } from '../domain/requirements';
import { setSheetCatalog } from '../state/persist';
import { getState } from '../state/store';
import { readRange, readSharedTab } from './sheetsApi';

const TAB = 'Requirements';
const PULL_INTERVAL_MS = 60_000;
let lastPullAt = 0;

/** Replaces the built-in item list with the sheet's Requirements tab. */
export async function pullRequirements(force = false): Promise<void> {
  if (!force && Date.now() - lastPullAt < PULL_INTERVAL_MS) return;
  lastPullAt = Date.now();
  const { config, token } = getState();
  try {
    const rows = token ? await readRange(TAB, 'A1:K') : await readSharedTab(config.spreadsheetId, TAB);
    const { items, skipped } = parseRequirementRows(rows);
    if (items.length > 0) setSheetCatalog(items, skipped);
  } catch {
    // The tab may be missing or private. Keep the current list and never break receipt sync.
  }
}
