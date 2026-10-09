/**
 * A counting semaphore: at most `limit` holders at once, the rest served in
 * arrival order.
 */
export class Slots {
  #limit: number;
  #held = 0;
  readonly #waiting: (() => void)[] = [];

  constructor(limit: number) {
    this.#limit = Slots.#checked(limit);
  }

  get held(): number {
    return this.#held;
  }

  get waiting(): number {
    return this.#waiting.length;
  }

  /** Resolves once a slot is free; the returned function gives it back (once). */
  async acquire(): Promise<() => void> {
    if (this.#held < this.#limit) {
      this.#held += 1;
    } else {
      // The slot is handed over by `release`, so `held` never dips in between.
      await new Promise<void>((resolve) => {
        this.#waiting.push(resolve);
      });
    }
    let released = false;
    return () => {
      if (!released) {
        released = true;
        this.#release();
      }
    };
  }

  /** A new ceiling; waiters it makes room for start at once. */
  resize(limit: number): void {
    this.#limit = Slots.#checked(limit);
    while (this.#held < this.#limit && this.#waiting.length > 0) {
      this.#held += 1;
      this.#waiting.shift()?.();
    }
  }

  #release(): void {
    const next = this.#held <= this.#limit ? this.#waiting.shift() : undefined;
    if (next === undefined) {
      this.#held -= 1;
      return;
    }
    next();
  }

  static #checked(limit: number): number {
    if (!Number.isSafeInteger(limit) || limit < 1) {
      throw new RangeError(`a slot limit must be a positive integer, got ${limit}`);
    }
    return limit;
  }
}

/**
 * Isolated parses one process runs at once, whatever asked for them (harvest
 * slots, archive members, index-time DOCX). Each thread may grow to its own
 * heap ceiling on top of the process's, and a fetched document plus its copy
 * sits beside it: on worker-core (640 MB heap in a 1 280 MB container) two
 * threads at 384 MB could already pass the limit, so one at a time is the
 * default. A process with room to spare raises it with `setIsolatedParseLimit`.
 */
export const DEFAULT_ISOLATED_PARSES = 1;

export const isolatedParses = new Slots(DEFAULT_ISOLATED_PARSES);

export function setIsolatedParseLimit(limit: number): void {
  isolatedParses.resize(limit);
}
