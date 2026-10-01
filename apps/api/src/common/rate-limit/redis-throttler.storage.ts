import type { ThrottlerStorage } from '@nestjs/throttler';
import { ensureError } from '@pintell/contracts';
import { z } from 'zod';

import type { ScriptRunner } from '../../infrastructure/redis/lua-script.js';
import type { LogSink } from '../logging/log-sink.js';

/** `ThrottlerStorage.increment`'s answer (not re-exported by @nestjs/throttler's index typing). */
export type ThrottlerRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>;

/**
 * Fixed-window counter with a block, atomically in one round trip.
 *
 * KEYS[1] hit counter, KEYS[2] block flag; ARGV[1] window ms, ARGV[2] limit,
 * ARGV[3] block ms. Returns { hits, window ms left, blocked 0/1, block ms left }.
 * While blocked, hits are not counted. Crossing the limit sets the block and
 * clears the counter, so the next window starts fresh once the block lifts.
 */
export const THROTTLE_SCRIPT = `
local blockTtl = redis.call('PTTL', KEYS[2])
if blockTtl > 0 then
  local hits = tonumber(redis.call('GET', KEYS[1]) or '0')
  return {hits, math.max(redis.call('PTTL', KEYS[1]), 0), 1, blockTtl}
end
local hits = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
if hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  redis.call('DEL', KEYS[1])
  return {hits, ttl, 1, tonumber(ARGV[3])}
end
return {hits, ttl, 0, 0}
`;

const replySchema = z.tuple([
  z.number().int().nonnegative(),
  z.number().int(),
  z.union([z.literal(0), z.literal(1)]),
  z.number().int(),
]);

/** Redis key prefix of rate-limit counters. */
export const RATE_LIMIT_KEY_PREFIX = 'pintell:rl:';
/**
 * After a Redis failure the limiter is bypassed this long, so an outage costs one
 * command timeout every few seconds instead of one per request. It is also how
 * often the outage is logged.
 */
const BYPASS_MS = 5000;

function seconds(milliseconds: number): number {
  return Math.max(0, Math.ceil(milliseconds / 1000));
}

/**
 * Throttler storage shared by every API replica. Both keys of one tracker carry the
 * same `{hash tag}`, so the script stays valid on Redis Cluster.
 *
 * When Redis cannot answer, requests are let through (fail open) and the outage is
 * logged: rate limiting protects capacity, and refusing all traffic because the
 * limiter is down would be the outage it exists to prevent. Paid work keeps its
 * own hard ceiling in PostgreSQL (token quota).
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  private bypassUntil = 0;

  constructor(
    private readonly throttle: ScriptRunner,
    private readonly logger: LogSink,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerRecord> {
    const allowed: ThrottlerRecord = {
      totalHits: 0,
      timeToExpire: seconds(ttl),
      isBlocked: false,
      timeToBlockExpire: 0,
    };
    if (Date.now() < this.bypassUntil) {
      return allowed;
    }
    const base = `${RATE_LIMIT_KEY_PREFIX}{${key}}`;
    try {
      const reply = await this.throttle(
        [`${base}:hits`, `${base}:block`],
        [Math.ceil(ttl), Math.floor(limit), Math.ceil(blockDuration)],
      );
      const [hits, windowMs, blocked, blockMs] = replySchema.parse(reply);
      return {
        totalHits: hits,
        timeToExpire: seconds(windowMs),
        isBlocked: blocked === 1,
        timeToBlockExpire: seconds(blockMs),
      };
    } catch (error) {
      this.bypassUntil = Date.now() + BYPASS_MS;
      this.logger.warn(
        { err: ensureError(error), throttlerName, bypassMs: BYPASS_MS },
        'rate limiter unavailable; allowing requests',
      );
      return allowed;
    }
  }
}
