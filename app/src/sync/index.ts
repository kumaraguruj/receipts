import { clearConfig, loadAllocationOutbox, loadReceiptOutbox, setConfig } from '../state/persist';
import { getState, setState, toast } from '../state/store';
import type { SheetConfig } from '../domain/types';
import { flushAllocations, resetAllocationSession, retryAllocationsNow } from './allocationSync';
import { clearToken, dropExpiredToken, redirectToSignIn, restoreSignIn } from './auth';
import { canRead, canWrite, currentProblem, errorMessage, reportFailure, reportSuccess } from './connection';
import { flushReceipts, pullFromSheet, receiptRetryDue, receiptWritesBusy, resetSheetSession, retryReceiptsNow } from './receiptSync';
import { readSharedTab, sheetsApi } from './sheetsApi';

const SYNC_MS = 5_000;
const PROBE_MS = 30_000;
let lastProbeAt = 0;

export function extractSpreadsheetId(input: string): string {
  const s = input.trim();
  return /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(s)?.[1] ?? s;
}

/** Smallest request that proves the sheet can be reached, for when auto-refresh is off. */
async function probe(): Promise<void> {
  if (Date.now() - lastProbeAt < PROBE_MS) return;
  lastProbeAt = Date.now();
  const { config, token } = getState();
  try {
    if (token) await sheetsApi('?fields=spreadsheetId');
    else await readSharedTab(config.spreadsheetId, config.sheetName);
    reportSuccess();
  } catch (err) {
    reportFailure(err);
  }
}

async function retryPendingReceipts(): Promise<void> {
  const before = loadReceiptOutbox()[0]?.lastError ?? '';
  const result = await flushReceipts();
  if (result.written.length > 0) toast(`Wrote ${result.written.length} pending change(s) to Google Sheet`);
  else if (!result.ok && result.error !== before) {
    toast(`Google Sheet write still failing (${result.pending} pending): ${result.error}`, 'error');
  }
}

async function tick(): Promise<void> {
  dropExpiredToken();
  const { online, config } = getState();
  if (!online || !canRead() || receiptWritesBusy()) return;
  if (canWrite() && loadReceiptOutbox().length > 0 && receiptRetryDue()) await retryPendingReceipts();
  if (document.hidden) return;
  if (config.autoSync) await pullFromSheet(true);
  else {
    if (canWrite() && loadAllocationOutbox().length > 0) await flushAllocations();
    await probe();
  }
}

/** Sends what is waiting right away instead of sitting out the retry delay, then reads the sheet. */
export async function syncNow(): Promise<void> {
  setState({ online: navigator.onLine });
  retryReceiptsNow();
  retryAllocationsNow();
  if (!navigator.onLine || !canRead()) return;
  if (canWrite() && loadReceiptOutbox().length > 0) await retryPendingReceipts();
  await pullFromSheet(true);
}

export async function tryAgain(): Promise<void> {
  await syncNow();
  if (currentProblem(getState())) toast('Still not connected', 'error');
}

/** Returns an error message, or nothing when the browser is on its way to Google. */
export function signInToSheet(config: SheetConfig): string | null {
  if (!config.spreadsheetId || !config.clientId) return 'Please enter both Google Sheet ID/URL and OAuth Client ID.';
  resetSheetSession();
  resetAllocationSession();
  setConfig({ ...config, publicReadOnly: false });
  redirectToSignIn();
  return null;
}

export async function connectReadOnly(config: SheetConfig): Promise<void> {
  if (!config.spreadsheetId) {
    setState({ diagnostic: { message: 'Please enter your Google Sheet URL or Spreadsheet ID first.', type: 'error' } });
    return;
  }
  setState({ diagnostic: { message: 'Reading shared Google Sheet...', type: 'info' } });
  try {
    await readSharedTab(config.spreadsheetId, config.sheetName); // connect only if it can be read
  } catch (err) {
    setState({ diagnostic: { message: `Shared Sheet Read Error: ${errorMessage(err)}`, type: 'error' } });
    return;
  }
  clearToken();
  resetSheetSession();
  resetAllocationSession();
  setConfig({ ...config, publicReadOnly: true });
  await pullFromSheet(false);
}

export function disconnectSheet(): void {
  clearToken();
  resetSheetSession();
  resetAllocationSession();
  clearConfig();
  setState({ diagnostic: null, hadSignIn: false, failures: 0, lastError: '' });
  toast('Disconnected Google Sheet.', 'info');
}

/** Starts sign-in recovery, the 5-second sync and the connection watch. Returns a stop function. */
export function startSync(): () => void {
  const justSignedIn = restoreSignIn();
  setState({ online: navigator.onLine });
  void (async () => {
    if (canWrite() && loadReceiptOutbox().length > 0) await retryPendingReceipts();
    await pullFromSheet(!justSignedIn);
  })();

  const onOnline = () => {
    setState({ online: true, failures: 0, lastError: '' });
    void syncNow();
  };
  const onOffline = () => setState({ online: false });
  const onVisible = () => {
    if (!document.hidden) void tick();
  };
  const timer = setInterval(() => void tick(), SYNC_MS);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    clearInterval(timer);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
