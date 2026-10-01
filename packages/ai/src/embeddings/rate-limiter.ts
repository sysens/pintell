import { setTimeout as delay } from 'node:timers/promises';

/** Waits `ms` milliseconds, or rejects when the signal aborts. */
export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

export const realSleep: Sleep = async (ms, signal) => {
  await delay(ms, undefined, signal === undefined ? undefined : { signal });
};

/**
 * Paces an embedding quota in **texts** per minute, not HTTP calls.
 *
 * The provider counts every text in a batch as a "request": one call carrying
 * a hundred texts spends the whole free-tier minute, and a second call a
 * second later is refused. The legacy limiter counted calls and let a flush of
 * 1,125 texts out as twelve "well within 90 per minute" calls — eleven times
 * the quota. The cost is charged before a batch goes out, so a hundred-text
 * call waits for a hundred texts' worth of budget instead of discovering
 * afterwards that it spent a minute it did not have.
 *
 * A single next-allowed instant, handed out strictly in order: concurrent
 * batches queue behind one budget rather than all waking into the same slot.
 */
export class TextRateLimiter {
  private nextAllowed = 0;
  private tail: Promise<void> = Promise.resolve();

  constructor(
    private readonly textsPerMinute: number,
    private readonly now: () => number,
    private readonly sleep: Sleep,
  ) {}

  get paced(): boolean {
    return this.textsPerMinute > 0;
  }

  acquire(texts: number, signal?: AbortSignal): Promise<void> {
    if (!this.paced) {
      return Promise.resolve();
    }
    const msPerText = 60_000 / this.textsPerMinute;
    const turn = this.tail.then(async () => {
      const now = this.now();
      if (now < this.nextAllowed) {
        await this.sleep(this.nextAllowed - now, signal);
      }
      this.nextAllowed = Math.max(now, this.nextAllowed) + texts * msPerText;
    });
    // The next caller waits for this turn whether it succeeds or is aborted;
    // the abort itself still reaches this caller through `turn`.
    this.tail = turn.then(
      () => undefined,
      () => undefined,
    );
    return turn;
  }
}
