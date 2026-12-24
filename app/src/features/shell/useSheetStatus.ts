import { useStore } from '../../state/store';
import { currentProblem } from '../../sync/connection';

export interface SheetStatus {
  connected: boolean;
  /** Connected and reachable right now. */
  live: boolean;
  dot: string;
  label: string;
  pill: string;
  pillClass: string;
}

const GREEN = 'bg-emerald-50 text-emerald-700 border-emerald-200';
const AMBER = 'bg-amber-50 text-amber-800 border-amber-200';
const RED = 'bg-red-50 text-red-700 border-red-200';

/** What the header and the Sheet Sync tab say about the Google Sheet. */
export function useSheetStatus(): SheetStatus {
  const problem = useStore(currentProblem);
  const { spreadsheetId, sheetName, publicReadOnly } = useStore(s => s.config);
  const signedIn = useStore(s => s.token !== null);
  const connected = Boolean(spreadsheetId && (signedIn || publicReadOnly));

  if (problem === 'offline' || problem === 'unreachable') {
    const label = problem === 'offline' ? 'Offline' : 'Sheet not reachable';
    return { connected, live: false, dot: 'bg-red-400', label, pill: label, pillClass: RED };
  }
  if (!connected) {
    return spreadsheetId
      ? { connected, live: false, dot: 'bg-amber-400', label: 'Sign In to Google Sheet', pill: 'Saved · Sign-In Required', pillClass: AMBER }
      : { connected, live: false, dot: 'bg-amber-400', label: 'Connect Google Sheet', pill: 'Not Connected', pillClass: AMBER };
  }
  const tab = sheetName || 'Receipts';
  return signedIn
    ? { connected, live: true, dot: 'bg-emerald-400', label: `Connected (${tab})`, pill: 'Connected · Live 5s Sync', pillClass: GREEN }
    : { connected, live: true, dot: 'bg-emerald-400', label: `Shared Read (${tab})`, pill: 'Connected (Shared Read Mode)', pillClass: GREEN };
}
