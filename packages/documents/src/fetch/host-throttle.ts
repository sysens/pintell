/** Legacy `HARVEST_PER_HOST_DELAY`: 1.5 s between two requests to one host. */
export const DEFAULT_PER_HOST_DELAY_MS = 1500;

export interface HostThrottleOptions {
  readonly delayMs?: number;
  /** Milliseconds on a monotonic clock. Injected in tests. */
  readonly now?: () => number;
}

/**
 * Per-host politeness: the earliest moment each host may be asked again.
 *
 * These hosts are somebody's file server, not an API with a quota. Spacing
 * requests per host rather than globally keeps a batch spread across twenty
 * borrowers fast while staying gentle on each of them. The worker owns the
 * scheduling (it delays the job by what `reserve` returns); this class only
 * keeps the arithmetic in one place.
 */
export class HostThrottle {
  readonly #delayMs: number;
  readonly #now: () => number;
  /** host → earliest time the next request may start. */
  readonly #nextAllowed = new Map<string, number>();

  constructor(options: HostThrottleOptions = {}) {
    this.#delayMs = options.delayMs ?? DEFAULT_PER_HOST_DELAY_MS;
    this.#now = options.now ?? (() => performance.now());
    if (!Number.isFinite(this.#delayMs) || this.#delayMs < 0) {
      throw new RangeError('delayMs must be a non-negative number');
    }
  }

  /** Milliseconds until `host` may be requested; 0 when it may be requested now. */
  waitFor(host: string): number {
    const next = this.#nextAllowed.get(host.toLowerCase());
    return next === undefined ? 0 : Math.max(0, next - this.#now());
  }

  /**
   * Claims the next slot for `host` and returns how long to wait before using
   * it. Claiming (rather than checking) is what keeps two concurrent callers
   * from both seeing "0" and hitting the host back to back.
   */
  reserve(host: string): number {
    const key = host.toLowerCase();
    const now = this.#now();
    this.#prune(now);
    const slot = Math.max(now, this.#nextAllowed.get(key) ?? now);
    this.#nextAllowed.set(key, slot + this.#delayMs);
    return slot - now;
  }

  /**
   * Records that a request to `host` finished now. The pause is measured from
   * completion, as in the legacy harvester, so a slow 60 MB download is not
   * followed immediately by the next request to the same server.
   */
  release(host: string): void {
    const key = host.toLowerCase();
    const after = this.#now() + this.#delayMs;
    this.#nextAllowed.set(key, Math.max(after, this.#nextAllowed.get(key) ?? after));
  }

  /** Hosts whose slot has passed constrain nothing; dropping them bounds memory. */
  #prune(now: number): void {
    for (const [host, next] of this.#nextAllowed) {
      if (next <= now) {
        this.#nextAllowed.delete(host);
      }
    }
  }
}
