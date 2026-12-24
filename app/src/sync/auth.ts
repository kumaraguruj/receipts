import { SESSION_KEYS, readSession, removeKey, writeSession } from '../lib/storage';
import { setConfig } from '../state/persist';
import { emptyAllocationDraft, emptyReceiptDraft, getState, setState, toast, type AllocationDraft, type ReceiptDraft } from '../state/store';

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const DEFAULT_LIFETIME_S = 3500;

interface StoredToken {
  token?: string;
  expiresAt?: number;
}

function saveToken(token: string, expiresInSec: number): void {
  const tokenExpiresAt = Date.now() + (expiresInSec || DEFAULT_LIFETIME_S) * 1000;
  writeSession(SESSION_KEYS.token, { token, expiresAt: tokenExpiresAt });
  setState({ token, tokenExpiresAt, hadSignIn: true });
}

export function clearToken(): void {
  removeKey('session', SESSION_KEYS.token);
  setState({ token: null, tokenExpiresAt: 0 });
}

/** Says so when the sign-in ends (about an hour), not at the next failed save. */
export function dropExpiredToken(): void {
  const { token, tokenExpiresAt } = getState();
  if (token && Date.now() >= tokenExpiresAt) clearToken();
}

/**
 * Leaves the page for Google sign-in. The redirect address must stay exactly the page's own
 * address, because that is what is registered for the OAuth client.
 */
export function redirectToSignIn(): void {
  const { config, receiptDraft, allocationDraft } = getState();
  writeSession(SESSION_KEYS.draft, { receiptDraft, allocationDraft });
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: window.location.origin + window.location.pathname,
    response_type: 'token',
    scope: SCOPE,
    include_granted_scopes: 'true',
    state: 'sass_gs_oauth',
  }).toString();
  window.location.assign(url.toString());
}

/** Puts back what was being typed when the person left for Google sign-in. */
function restoreDrafts(): void {
  const saved = readSession<{ receiptDraft?: Partial<ReceiptDraft>; allocationDraft?: Partial<AllocationDraft> } | null>(SESSION_KEYS.draft, null);
  removeKey('session', SESSION_KEYS.draft);
  if (!saved) return;
  setState({
    receiptDraft: { ...emptyReceiptDraft(), ...saved.receiptDraft },
    allocationDraft: { ...emptyAllocationDraft(), ...saved.allocationDraft },
  });
}

/** Returns true when this page load is the way back from a successful Google sign-in. */
export function restoreSignIn(): boolean {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('access_token');
  const error = params.get('error');
  if (token || error) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    restoreDrafts();
  }
  if (token) {
    saveToken(token, Number(params.get('expires_in')));
    setConfig({ ...getState().config, publicReadOnly: false });
    return true;
  }
  if (error) toast(`Google sign-in did not finish: ${error.replace(/_/g, ' ')}`, 'error');

  const stored = readSession<StoredToken | null>(SESSION_KEYS.token, null);
  if (stored?.token) {
    const live = (stored.expiresAt ?? 0) > Date.now() + 30_000;
    setState(live ? { token: stored.token, tokenExpiresAt: stored.expiresAt!, hadSignIn: true } : { hadSignIn: true });
  }
  return false;
}
