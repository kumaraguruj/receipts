/**
 * Storage keys are shared with the original single-file app, so receipts, unsent changes and the
 * sheet connection saved by either version are read by the other. Do not rename them.
 */
export const KEYS = {
  receipts: 'sass_receipts_2026_v1',
  sheetConfig: 'sass_gs_oauth_config_v1',
  whatsapp: 'sass_wa_config_v1',
  snapshots: 'sass_vault_snapshots_v1',
  receiptOutbox: 'sass_gs_outbox_v1',
  requirements: 'sass_requirements_sheet_v1',
  allocations: 'sass_allocations_2026_v1',
  allocationOutbox: 'sass_gs_alloc_outbox_v1',
  // v2: sizes saved while 25 was the default are left behind, so every device starts at 10.
  pageSizes: 'sass_list_page_sizes_v2',
  /** Findings marked "Not a problem" in the Predictive Hub, on this device. */
  hubDismissed: 'sass_hub_dismissed_v1',
} as const;

export const SESSION_KEYS = {
  token: 'sass_gs_session_token_v1',
  draft: 'sass_receipt_draft_v1',
} as const;

function read<T>(storage: () => Storage, key: string, fallback: T): T {
  try {
    const raw = storage().getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(storage: () => Storage, key: string, value: unknown): boolean {
  try {
    storage().setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage full or blocked
  }
}

const local = () => localStorage;
const session = () => sessionStorage;

export const readLocal = <T>(key: string, fallback: T): T => read(local, key, fallback);
export const writeLocal = (key: string, value: unknown): boolean => write(local, key, value);
export const readSession = <T>(key: string, fallback: T): T => read(session, key, fallback);
export const writeSession = (key: string, value: unknown): boolean => write(session, key, value);

export function readLocalArray<T>(key: string): T[] {
  const value = readLocal<unknown>(key, []);
  return Array.isArray(value) ? (value as T[]) : [];
}

export function removeKey(kind: 'local' | 'session', key: string): void {
  try {
    (kind === 'local' ? localStorage : sessionStorage).removeItem(key);
  } catch {
    /* storage blocked: nothing to remove */
  }
}
