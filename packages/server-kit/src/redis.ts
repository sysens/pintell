import { ensureError } from '@pintell/contracts';
import { Redis, type RedisOptions } from 'ioredis';

import { withTimeout } from './timeout.js';

export type { Redis } from 'ioredis';

/**
 * - `queue-worker`: BullMQ worker connections. BullMQ requires
 *   `maxRetriesPerRequest: null` for blocking commands; commands wait out a
 *   reconnect instead of failing a job halfway.
 * - `queue-producer`: queues used on the request path. Fail fast: with Redis
 *   down an HTTP request should get an error in milliseconds, not hang.
 * - `cache`: connects on first use; a slow or absent Redis degrades to the
 *   database instead of stalling requests.
 */
export type RedisPurpose = 'queue-worker' | 'queue-producer' | 'cache';

export interface RedisErrorSink {
  warn(details: { err: Error; purpose: RedisPurpose }, message: string): void;
}

export interface CreateRedisOptions {
  readonly purpose: RedisPurpose;
  /** Shown in `CLIENT LIST` as `<service>:<purpose>`, to tell connections apart. */
  readonly service?: string;
  /** Receives connection errors; ioredis otherwise prints them to stderr itself. */
  readonly logger?: RedisErrorSink;
}

/** TCP keep-alive probe delay: detects half-open connections behind NAT/load balancers. */
const KEEP_ALIVE_MS = 30_000;
const CONNECT_TIMEOUT_MS = 10_000;

/** Connection options per purpose (exported for tests and for BullMQ `connection` objects). */
export function redisOptionsFor(purpose: RedisPurpose, service = 'pintell'): RedisOptions {
  const common: RedisOptions = {
    connectionName: `${service}:${purpose}`,
    keepAlive: KEEP_ALIVE_MS,
    connectTimeout: CONNECT_TIMEOUT_MS,
  };
  switch (purpose) {
    case 'queue-worker':
      return { ...common, maxRetriesPerRequest: null, enableReadyCheck: true };
    case 'queue-producer':
      return {
        ...common,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        commandTimeout: 5000,
      };
    case 'cache':
      // The offline queue stays on: with `lazyConnect` the first command is what
      // opens the connection, and without the queue it would fail immediately.
      return { ...common, lazyConnect: true, maxRetriesPerRequest: 1, commandTimeout: 1000 };
  }
}

/** Opens (or, for `cache`, prepares) a Redis connection for `url` (`redis://` or `rediss://`). */
export function createRedis(url: string, options: CreateRedisOptions): Redis {
  const redis = new Redis(url, redisOptionsFor(options.purpose, options.service));
  const { logger } = options;
  if (logger !== undefined) {
    redis.on('error', (error: Error) => {
      logger.warn({ err: error, purpose: options.purpose }, 'redis connection error');
    });
  }
  return redis;
}

export type CloseOutcome =
  | { readonly status: 'already-closed' | 'quit' }
  | { readonly status: 'disconnected'; readonly cause?: Error };

/**
 * Closes a connection at shutdown: `QUIT` waits for pending replies; when that
 * does not finish in `timeoutMs` (Redis unreachable) the socket is dropped.
 * The outcome says which happened (and why a quit failed), so it can be logged.
 */
export async function closeRedis(redis: Redis, timeoutMs = 5000): Promise<CloseOutcome> {
  if (redis.status === 'end') {
    return { status: 'already-closed' };
  }
  if (redis.status === 'wait') {
    redis.disconnect();
    return { status: 'disconnected' };
  }
  try {
    await withTimeout(redis.quit(), timeoutMs, 'redis quit');
    return { status: 'quit' };
  } catch (error) {
    redis.disconnect();
    return { status: 'disconnected', cause: ensureError(error) };
  }
}
