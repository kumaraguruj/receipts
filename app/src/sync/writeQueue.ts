/**
 * Runs sheet writes one at a time, in this tab and across tabs of the same browser, so two tabs
 * never send the same queued change twice.
 */
const LOCK = 'sass-sheet-write';
const FIRST_RETRY_MS = 5_000;
const MAX_RETRY_MS = 60_000;

export class WriteQueue {
  private chain: Promise<unknown> = Promise.resolve();
  private retryDelay = FIRST_RETRY_MS;
  private nextRetryAt = 0;
  private inFlight = 0;
  private epoch = 0;

  constructor(private readonly name: string) {}

  get busy(): boolean {
    return this.inFlight > 0;
  }

  get retryDue(): boolean {
    return Date.now() >= this.nextRetryAt;
  }

  /** Call when a change is queued: it is due now, and reads already under way are out of date. */
  markChanged(): void {
    this.epoch++;
    this.retryNow();
  }

  retryNow(): void {
    this.retryDelay = FIRST_RETRY_MS;
    this.nextRetryAt = 0;
  }

  backOff(): void {
    this.nextRetryAt = Date.now() + this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_MS);
  }

  /** Returns a check that is true once a write has overlapped a read that started now. */
  watchForWrites(): () => boolean {
    const start = this.epoch;
    return () => this.busy || this.epoch !== start;
  }

  run<T>(job: () => Promise<T>): Promise<T> {
    const guarded = async () => {
      this.inFlight++;
      try {
        return navigator.locks ? await navigator.locks.request(`${LOCK}-${this.name}`, job) : await job();
      } finally {
        this.inFlight--;
        this.epoch++;
      }
    };
    const result = this.chain.then(guarded, guarded);
    this.chain = result.catch(() => undefined);
    return result as Promise<T>;
  }
}

export interface FlushResult<W> {
  ok: boolean;
  written: W[];
  pending: number;
  error: string;
}
