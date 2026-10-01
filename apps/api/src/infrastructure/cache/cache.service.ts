import { Global, Injectable, Module } from '@nestjs/common';
import { ensureError, type JsonValue } from '@pintell/contracts';
import type { Redis } from '@pintell/server-kit';
import { InjectPinoLogger } from 'nestjs-pino';
import type { z } from 'zod';

import { serviceUnavailable } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { InjectCacheRedis } from '../redis/redis.tokens.js';
import { type CacheTag, cacheEntryKey, cacheTagKey } from './cache-keys.js';

export interface CacheSpec<Value> {
  /** `tenders:list`, `tenders:facets` — lower-case segments joined by `:`. */
  readonly namespace: string;
  /** Anything that identifies the variant (the validated query); hashed. */
  readonly key: JsonValue;
  readonly ttlSeconds: number;
  /** Data sets the value derives from; bumping one invalidates the entry. */
  readonly tags?: readonly CacheTag[];
  /** Re-validates what comes back from Redis; the cache is a boundary like any other. */
  readonly schema: z.ZodType<Value>;
}

/** After a Redis failure the cache is bypassed this long instead of timing out per request. */
const BREAKER_OPEN_MS = 5000;

/**
 * Read-through JSON cache in Redis with TTLs and tag-version invalidation (key
 * scheme in cache-keys.ts). Concurrent misses for the same key in this process
 * share one load. Redis trouble never fails a request: the value is loaded from the
 * source and the failure is logged.
 */
@Injectable()
export class CacheService {
  private readonly inFlight = new Map<string, Promise<string | undefined>>();
  private breakerOpenUntil = 0;

  constructor(
    @InjectCacheRedis() private readonly redis: Redis,
    @InjectPinoLogger(CacheService.name) private readonly logger: LogSink,
  ) {}

  async getOrLoad<Value>(spec: CacheSpec<Value>, load: () => Promise<Value>): Promise<Value> {
    if (!Number.isInteger(spec.ttlSeconds) || spec.ttlSeconds < 1) {
      throw new RangeError('Cache TTL must be a positive whole number of seconds');
    }
    const key = await this.entryKey(spec);
    if (key === null) {
      return load();
    }
    const cached = await this.read(key, spec.schema);
    if (cached !== undefined) {
      return cached;
    }
    const pending = this.inFlight.get(key);
    if (pending !== undefined) {
      const shared = await pending;
      const parsed = shared === undefined ? undefined : this.decode(shared, spec.schema);
      return parsed ?? load();
    }

    let resolveShared: (payload: string | undefined) => void = () => undefined;
    this.inFlight.set(
      key,
      new Promise((resolve) => {
        resolveShared = resolve;
      }),
    );
    try {
      const value = await load();
      const payload = JSON.stringify(value);
      resolveShared(payload);
      await this.write(key, payload, spec.ttlSeconds);
      return value;
    } catch (error) {
      resolveShared(undefined);
      throw error;
    } finally {
      this.inFlight.delete(key);
    }
  }

  /**
   * Makes every entry that depends on `tags` unreachable. Unlike reads this fails
   * loudly (503): a silently skipped invalidation would serve stale data for a TTL.
   */
  async invalidateTags(tags: readonly CacheTag[]): Promise<void> {
    try {
      await Promise.all(tags.map((tag) => this.redis.incr(cacheTagKey(tag))));
    } catch (error) {
      throw serviceUnavailable(ensureError(error));
    }
  }

  private async entryKey<Value>(spec: CacheSpec<Value>): Promise<string | null> {
    const tags = [...new Set(spec.tags ?? [])].sort();
    if (tags.length === 0) {
      return cacheEntryKey(spec.namespace, spec.key, []);
    }
    const versions = await this.guard(() => this.redis.mget(...tags.map(cacheTagKey)));
    if (versions === undefined) {
      return null;
    }
    return cacheEntryKey(
      spec.namespace,
      spec.key,
      tags.map((tag, index) => [tag, Number(versions[index] ?? 0)] as const),
    );
  }

  private async read<Value>(key: string, schema: z.ZodType<Value>): Promise<Value | undefined> {
    const raw = await this.guard(() => this.redis.get(key));
    return raw === undefined || raw === null ? undefined : this.decode(raw, schema);
  }

  private async write(key: string, payload: string | undefined, ttlSeconds: number) {
    if (payload !== undefined) {
      await this.guard(() => this.redis.set(key, payload, 'EX', ttlSeconds));
    }
  }

  private decode<Value>(raw: string, schema: z.ZodType<Value>): Value | undefined {
    try {
      const parsed = schema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return parsed.data;
      }
    } catch (error) {
      this.logger.warn({ err: ensureError(error) }, 'unreadable cache entry');
      return undefined;
    }
    // A shape change between releases: treated as a miss and overwritten.
    this.logger.debug({}, 'cache entry no longer matches its schema');
    return undefined;
  }

  private async guard<Result>(command: () => Promise<Result>): Promise<Result | undefined> {
    if (Date.now() < this.breakerOpenUntil) {
      return undefined;
    }
    try {
      return await command();
    } catch (error) {
      this.breakerOpenUntil = Date.now() + BREAKER_OPEN_MS;
      this.logger.warn(
        { err: ensureError(error), bypassMs: BREAKER_OPEN_MS },
        'cache unavailable; serving from the source',
      );
      return undefined;
    }
  }
}

@Global()
@Module({ providers: [CacheService], exports: [CacheService] })
export class CacheModule {}
