import type { Redis } from '@pintell/server-kit';

/**
 * The few string-key operations services need from Redis, as a narrow interface:
 * callers state intent (`setIfAbsent`) instead of command flags, and tests use an
 * in-memory implementation.
 */
export interface KeyValueStore {
  /** `SET key value PX ttl NX`; true when this call created the key. */
  setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export function redisKeyValueStore(redis: Redis): KeyValueStore {
  return {
    setIfAbsent: async (key, value, ttlMs) =>
      (await redis.set(key, value, 'PX', ttlMs, 'NX')) === 'OK',
    get: (key) => redis.get(key),
    set: async (key, value, ttlMs) => {
      await redis.set(key, value, 'PX', ttlMs);
    },
    delete: async (key) => {
      await redis.del(key);
    },
  };
}
