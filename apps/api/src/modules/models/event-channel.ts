/**
 * Turns callbacks (a model stream's text listener) into an async iterable a
 * generator can `yield*` from. Unbounded by design: one answer is at most a
 * few thousand tokens, and the producer is the model, not the network.
 */
export class EventChannel<Item> {
  private readonly items: Item[] = [];
  private wake: (() => void) | null = null;
  private ended = false;

  push(item: Item): void {
    if (this.ended) {
      return;
    }
    this.items.push(item);
    this.notify();
  }

  /** No more items; `drain` finishes once the buffer is empty. */
  end(): void {
    this.ended = true;
    this.notify();
  }

  async *drain(): AsyncGenerator<Item, void, undefined> {
    for (;;) {
      if (this.items.length > 0) {
        yield* this.items.splice(0, this.items.length);
        continue;
      }
      if (this.ended) {
        return;
      }
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
  }

  private notify(): void {
    const wake = this.wake;
    this.wake = null;
    wake?.();
  }
}

/**
 * Runs `work` with an emitter and yields what it emits while it runs, then
 * returns its result. The work's rejection surfaces after the events it
 * emitted before failing.
 */
export async function* streamWhile<Item, Result>(
  work: (emit: (item: Item) => void) => Promise<Result>,
): AsyncGenerator<Item, Result, undefined> {
  const channel = new EventChannel<Item>();
  const running = work((item) => {
    channel.push(item);
  }).finally(() => {
    channel.end();
  });
  // Observed here so an early rejection is not reported as unhandled while draining.
  running.catch(() => undefined);
  yield* channel.drain();
  return running;
}
