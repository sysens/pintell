import { setTimeout as delay } from 'node:timers/promises';

/** Waits `ms` milliseconds, or rejects early when `signal` aborts. Injected so tests never sleep. */
export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

/** Current time. Injected so staleness and backoff arithmetic can be tested at fixed instants. */
export type Clock = () => Date;

export const realSleep: Sleep = async (ms, signal) => {
  if (ms <= 0) {
    return;
  }
  await delay(ms, undefined, signal === undefined ? undefined : { signal });
};

export const systemClock: Clock = () => new Date();

/**
 * Keeps a minimum quiet gap between the end of one request and the start of
 * the next — the politeness a single-server upstream needs. The first request
 * goes out at once; a gap of 0 disables pacing.
 */
export class Pacer {
  private lastFinishedAt: number | null = null;

  constructor(
    private readonly gapMs: number,
    private readonly sleep: Sleep,
    private readonly clock: Clock,
  ) {}

  /** Resolves once the gap since the previous request has elapsed. */
  async wait(signal?: AbortSignal): Promise<void> {
    if (this.gapMs <= 0 || this.lastFinishedAt === null) {
      return;
    }
    const elapsed = this.clock().getTime() - this.lastFinishedAt;
    if (elapsed < this.gapMs) {
      await this.sleep(this.gapMs - elapsed, signal);
    }
  }

  /** Records that a request (successful or not) has just finished. */
  markFinished(): void {
    this.lastFinishedAt = this.clock().getTime();
  }
}
