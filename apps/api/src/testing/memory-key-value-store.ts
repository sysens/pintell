import type { KeyValueStore } from '../infrastructure/redis/key-value-store.js';

/** `KeyValueStore` in memory with an injectable clock, for tests. */
export class MemoryKeyValueStore implements KeyValueStore {
  readonly entries = new Map<string, { value: string; expiresAt: number }>();
  /** When set, every call rejects with it (a Redis outage). */
  failure: Error | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean> {
    return this.run(() => {
      if (this.live(key) !== null) {
        return false;
      }
      this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
      return true;
    });
  }

  get(key: string): Promise<string | null> {
    return this.run(() => this.live(key));
  }

  set(key: string, value: string, ttlMs: number): Promise<void> {
    return this.run(() => {
      this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
    });
  }

  delete(key: string): Promise<void> {
    return this.run(() => {
      this.entries.delete(key);
    });
  }

  private live(key: string): string | null {
    const entry = this.entries.get(key);
    if (entry === undefined || entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value;
  }

  private run<Result>(operation: () => Result): Promise<Result> {
    return this.failure === null ? Promise.resolve(operation()) : Promise.reject(this.failure);
  }
}
