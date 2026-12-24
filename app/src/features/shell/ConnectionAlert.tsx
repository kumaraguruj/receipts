import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { openTab } from '../../actions/receipts';
import { getState, toast, useStore, type AppState } from '../../state/store';
import { currentProblem, type ConnectionProblem } from '../../sync/connection';
import { signInToSheet, tryAgain } from '../../sync';

const KEPT = 'Receipts you save now stay on this device';
const LAST_ROWS = 'You are seeing the last rows read from the Google Sheet.';

interface AlertCopy {
  title: string;
  text: string;
  action: string;
}

function alertCopy(problem: ConnectionProblem, s: AppState): AlertCopy {
  const n = s.receiptOutbox.length + s.allocationOutbox.length;
  const waiting = n === 0 ? '' : ` ${n} change${n === 1 ? ' is' : 's are'} waiting to be sent.`;
  const readOnly = s.config.publicReadOnly && !s.token;
  switch (problem) {
    case 'offline':
      return {
        title: 'No internet connection',
        text: !s.config.spreadsheetId
          ? 'Receipts are still saved on this device.'
          : readOnly
            ? LAST_ROWS
            : `${KEPT} and go to the Google Sheet when you are back online.${waiting}`,
        action: 'Try again',
      };
    case 'signin':
      return {
        title: s.hadSignIn ? 'Google sign-in expired' : 'Not signed in to Google',
        text: `${KEPT} until you sign in.${waiting}`,
        action: 'Sign in',
      };
    case 'unreachable':
      return {
        title: 'Google Sheet connection lost',
        text: readOnly ? `${s.lastError} ${LAST_ROWS}` : `${s.lastError} ${KEPT}, and the app keeps trying.${waiting}`,
        action: 'Try again',
      };
  }
}

/** Publishes the bar's size as CSS variables, so the page and the toasts make room for it. */
function useReservedSpace(visible: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!visible || !bar) return;
    const root = document.documentElement;
    const place = () => {
      const nav = document.querySelector<HTMLElement>('.mobile-nav')?.offsetHeight ?? 0;
      root.style.setProperty('--mobile-nav-height', `${nav}px`);
      root.style.setProperty('--conn-alert-height', `${bar.offsetHeight}px`);
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(bar);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      root.style.removeProperty('--conn-alert-height');
    };
  }, [visible]);
  return ref;
}

export function ConnectionAlert() {
  const problem = useStore(currentProblem);
  const title = useStore(s => (problem ? alertCopy(problem, s).title : ''));
  const text = useStore(s => (problem ? alertCopy(problem, s).text : ''));
  const action = useStore(s => (problem ? alertCopy(problem, s).action : ''));
  const [dismissed, setDismissed] = useState<ConnectionProblem | null>(null);
  const [trying, setTrying] = useState(false);
  const previous = useRef<ConnectionProblem | null>(null);
  const visible = problem !== null && problem !== dismissed;
  const ref = useReservedSpace(visible);

  useEffect(() => {
    if (!problem && previous.current === 'offline') toast('Back online');
    if (!problem && previous.current === 'unreachable' && getState().config.spreadsheetId) toast('Connected to the Google Sheet again');
    previous.current = problem;
    setDismissed(null); // hiding the bar lasts until the problem changes
  }, [problem]);

  async function act() {
    if (problem === 'signin') {
      const { config } = getState();
      if (!config.clientId || signInToSheet(config)) openTab('export');
      return;
    }
    setTrying(true);
    try {
      await tryAgain();
    } finally {
      setTrying(false);
    }
  }

  if (!visible) return null;
  return (
    <div ref={ref} id="conn-alert" role="alert" className={`conn-alert fixed inset-x-0 z-30 shadow-lg ${problem === 'signin' ? 'is-signin' : ''}`}>
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2.5 flex items-start sm:items-center gap-3">
        <div className="flex-1 min-w-0 leading-snug">
          <p id="conn-alert-title" className="text-sm font-bold">
            {title}
          </p>
          <p id="conn-alert-text" className="text-xs sm:text-[13px] mt-0.5 break-words">
            {text}
          </p>
        </div>
        <button
          type="button"
          id="conn-alert-action"
          onClick={() => void act()}
          disabled={trying}
          className="conn-alert-btn min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          {trying ? 'Trying...' : action}
        </button>
        <button
          type="button"
          onClick={() => setDismissed(problem)}
          aria-label="Hide this alert"
          title="Hide"
          className="min-h-[38px] min-w-[32px] rounded-lg text-lg leading-none font-semibold shrink-0 cursor-pointer"
        >
          &times;
        </button>
      </div>
    </div>
  );
}
