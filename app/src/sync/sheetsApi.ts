import { getState } from '../state/store';
import { clearToken } from './auth';

export type SheetRow = readonly unknown[];

/** A request that hangs this long counts as a lost connection. */
const REQUEST_TIMEOUT_MS = 20_000;

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } catch (err) {
    throw ctl.signal.aborted ? new Error('Request timed out') : err;
  } finally {
    clearTimeout(timer);
  }
}

/** Calls the Sheets API v4 on the connected spreadsheet. */
export async function sheetsApi<T>(path: string, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown): Promise<T> {
  const { token, config } = getState();
  if (!token) throw new Error('Not signed in to Google');
  const res = await fetchWithTimeout(`https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 401) {
    // Only drop the token this request used: a newer one may already be in place.
    if (getState().token === token) clearToken();
    throw new Error('Google sign-in expired');
  }
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: { message?: string } }).error?.message || `HTTP ${res.status}`);
  return data as T;
}

/** Reads a tab of a sheet shared as "Anyone with the link", without signing in. */
export async function readSharedTab(spreadsheetId: string, tab: string): Promise<SheetRow[]> {
  const res = await fetchWithTimeout(`https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(tab)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}. Make sure Share is set to "Anyone with the link can view".`);
  const text = await res.text();
  if (!text.includes('google.visualization.Query.setResponse')) {
    throw new Error('Sheet is private. Set Share → General access → "Anyone with the link (Viewer)" or sign in with Google.');
  }
  const payload = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as {
    status?: string;
    errors?: { detailed_message?: string }[];
    table?: { cols?: { label?: string; id?: string }[]; rows?: { c?: ({ f?: string; v?: unknown } | null)[] }[] };
  };
  if (payload.status === 'error') throw new Error(payload.errors?.[0]?.detailed_message || 'Could not read shared sheet.');
  return [
    (payload.table?.cols ?? []).map(c => c.label || c.id || ''),
    ...(payload.table?.rows ?? []).map(r => (r.c ?? []).map(cell => cell?.f ?? cell?.v ?? '')),
  ];
}

export const tabRef = (tab: string): string => `'${tab.replace(/'/g, "''")}'`;

export function colLetter(idx: number): string {
  let s = '';
  for (let n = idx + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const valuesPath = (tab: string, range: string) => `/values/${encodeURIComponent(`${tabRef(tab)}!${range}`)}`;

export async function readRange(tab: string, range: string): Promise<SheetRow[]> {
  return (await sheetsApi<{ values?: SheetRow[] }>(valuesPath(tab, range))).values ?? [];
}

/** One column as a flat list; index 0 is row 1. */
export async function readColumn(tab: string, col: string): Promise<unknown[]> {
  const data = await sheetsApi<{ values?: unknown[][] }>(`${valuesPath(tab, `${col}1:${col}`)}?majorDimension=COLUMNS`);
  return data.values?.[0] ?? [];
}

export async function writeRange(tab: string, range: string, values: SheetRow[], input: 'USER_ENTERED' | 'RAW' = 'USER_ENTERED'): Promise<void> {
  await sheetsApi(`${valuesPath(tab, range)}?valueInputOption=${input}`, 'PUT', { values });
}

/** Appends one row and returns its row number, when Google reports it. */
export async function appendRow(tab: string, lastCol: string, row: SheetRow): Promise<number | null> {
  const res = await sheetsApi<{ updates?: { updatedRange?: string } }>(
    `${valuesPath(tab, `A1:${lastCol}1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    'POST',
    { values: [row] },
  );
  const m = /![A-Z]+(\d+)/.exec(res.updates?.updatedRange ?? '');
  return m ? Number(m[1]) : null;
}

export const batchUpdate = (requests: unknown[]): Promise<unknown> => sheetsApi(':batchUpdate', 'POST', { requests });

export async function findSheetId(tab: string): Promise<number | null> {
  const meta = await sheetsApi<{ sheets?: { properties?: { sheetId: number; title: string } }[] }>('?fields=sheets(properties(sheetId,title))');
  return meta.sheets?.find(s => s.properties?.title === tab)?.properties?.sheetId ?? null;
}

export const deleteRow = (sheetId: number, row: number): Promise<unknown> =>
  batchUpdate([{ deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row } } }]);

/**
 * Entered like typing in the sheet, text such as "042", "12/3" or a phone number would become a
 * number or a date. A leading apostrophe keeps it as typed.
 */
export const asText = (v: unknown): string => {
  const s = String(v ?? '');
  return s === '' ? '' : `'${s}`;
};
