import { getState, setState, type AppState } from '../state/store';

/**
 * offline: no internet on the device.
 * signin: a writable sheet is set up, but the Google sign-in is missing or expired.
 * unreachable: signed in, but the sheet cannot be read or written.
 */
export type ConnectionProblem = 'offline' | 'signin' | 'unreachable';

/** One failed background read is ignored; the second in a row raises the alert. */
const FAILURES_BEFORE_ALERT = 2;

type ConnState = Pick<AppState, 'online' | 'config' | 'token' | 'failures'>;

export function currentProblem({ online, config, token, failures }: ConnState): ConnectionProblem | null {
  if (!online) return 'offline';
  if (!config.spreadsheetId) return null;
  if (!token && !config.publicReadOnly) return 'signin';
  return failures >= FAILURES_BEFORE_ALERT ? 'unreachable' : null;
}

export const canWrite = (s: Pick<AppState, 'token' | 'config'> = getState()): boolean => Boolean(s.token && s.config.spreadsheetId && !s.config.publicReadOnly);

export const canRead = (s: Pick<AppState, 'token' | 'config'> = getState()): boolean => Boolean(s.config.spreadsheetId && (s.token || s.config.publicReadOnly));

const NETWORK_ERROR = /failed to fetch|networkerror|load failed|network request failed|timed? ?out|abort/i;

export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** `immediate`: someone is waiting on this one (a save or a manual read), so alert at once. */
export function reportFailure(err: unknown, immediate = false): void {
  const message = errorMessage(err);
  setState(s => ({
    failures: immediate ? Math.max(s.failures + 1, FAILURES_BEFORE_ALERT) : s.failures + 1,
    lastError: NETWORK_ERROR.test(message) ? 'Google did not answer. Check the Wi-Fi or mobile data.' : `Google said: ${message}`,
  }));
}

export function reportSuccess(): void {
  const s = getState();
  if (s.failures || s.lastError) setState({ failures: 0, lastError: '' });
}
