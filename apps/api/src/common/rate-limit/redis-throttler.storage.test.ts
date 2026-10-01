import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { redisScript, type ScriptRunner } from '../../infrastructure/redis/lua-script.js';
import { silentLog } from '../logging/log-sink.js';
import {
  RATE_LIMIT_KEY_PREFIX,
  RedisThrottlerStorage,
  THROTTLE_SCRIPT,
} from './redis-throttler.storage.js';

/**
 * An in-memory model of THROTTLE_SCRIPT over the Redis commands it uses (GET,
 * INCR, PTTL, PEXPIRE, SET PX, DEL), line for line. It pins down the contract the
 * storage relies on; the Lua itself runs against real Redis in integration.
 */
class ScriptedRedis {
  readonly calls: { keys: readonly string[]; args: readonly (string | number)[] }[] = [];
  private readonly data = new Map<string, { value: number; expiresAt: number | null }>();

  readonly run: ScriptRunner = (keys, args) => {
    this.calls.push({ keys, args });
    const [hitsKey = '', blockKey = ''] = keys;
    const [windowMs = 0, limit = 0, blockMs = 0] = args.map(Number);
    const blockTtl = this.pttl(blockKey);
    if (blockTtl > 0) {
      return Promise.resolve([
        this.live(hitsKey)?.value ?? 0,
        Math.max(this.pttl(hitsKey), 0),
        1,
        blockTtl,
      ]);
    }
    const hits = (this.live(hitsKey)?.value ?? 0) + 1;
    this.data.set(hitsKey, { value: hits, expiresAt: this.live(hitsKey)?.expiresAt ?? null });
    let ttl = this.pttl(hitsKey);
    if (ttl < 0) {
      this.data.set(hitsKey, { value: hits, expiresAt: Date.now() + windowMs });
      ttl = windowMs;
    }
    if (hits > limit) {
      this.data.set(blockKey, { value: 1, expiresAt: Date.now() + blockMs });
      this.data.delete(hitsKey);
      return Promise.resolve([hits, ttl, 1, blockMs]);
    }
    return Promise.resolve([hits, ttl, 0, 0]);
  };

  private live(key: string) {
    const entry = this.data.get(key);
    if (entry?.expiresAt !== null && entry !== undefined && entry.expiresAt <= Date.now()) {
      this.data.delete(key);
      return undefined;
    }
    return entry;
  }

  private pttl(key: string): number {
    const entry = this.live(key);
    if (entry === undefined) {
      return -2;
    }
    return entry.expiresAt === null ? -1 : entry.expiresAt - Date.now();
  }
}

const MINUTE = 60_000;

describe('RedisThrottlerStorage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-09-24T10:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts hits in a fixed window and reports seconds to reset', async () => {
    const redis = new ScriptedRedis();
    const storage = new RedisThrottlerStorage(redis.run, silentLog);
    await storage.increment('member:abc', MINUTE, 3, MINUTE, 'member');
    vi.advanceTimersByTime(20_500);
    const second = await storage.increment('member:abc', MINUTE, 3, MINUTE, 'member');
    expect(second).toEqual({
      totalHits: 2,
      timeToExpire: 40,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
  });

  it('blocks past the limit, stops counting while blocked, then starts a fresh window', async () => {
    const redis = new ScriptedRedis();
    const storage = new RedisThrottlerStorage(redis.run, silentLog);
    for (let hit = 0; hit < 2; hit += 1) {
      await storage.increment('chat:u1', MINUTE, 2, 30_000, 'chat');
    }
    const blocked = await storage.increment('chat:u1', MINUTE, 2, 30_000, 'chat');
    expect(blocked).toMatchObject({ isBlocked: true, timeToBlockExpire: 30 });

    vi.advanceTimersByTime(10_000);
    const stillBlocked = await storage.increment('chat:u1', MINUTE, 2, 30_000, 'chat');
    expect(stillBlocked).toMatchObject({ isBlocked: true, timeToBlockExpire: 20, totalHits: 0 });

    vi.advanceTimersByTime(20_000);
    const fresh = await storage.increment('chat:u1', MINUTE, 2, 30_000, 'chat');
    expect(fresh).toMatchObject({ isBlocked: false, totalHits: 1 });
  });

  it('keeps both keys of a tracker in one Redis Cluster hash slot', async () => {
    const redis = new ScriptedRedis();
    await new RedisThrottlerStorage(redis.run, silentLog).increment(
      'default:ff',
      MINUTE,
      5,
      MINUTE,
      'default',
    );
    expect(redis.calls[0]).toEqual({
      keys: [
        `${RATE_LIMIT_KEY_PREFIX}{default:ff}:hits`,
        `${RATE_LIMIT_KEY_PREFIX}{default:ff}:block`,
      ],
      args: [MINUTE, 5, MINUTE],
    });
  });

  it('fails open on a Redis error, logs it, and bypasses Redis for a few seconds', async () => {
    const run = vi.fn<ScriptRunner>(() => Promise.reject(new Error('ECONNREFUSED')));
    const warn = vi.fn();
    const storage = new RedisThrottlerStorage(run, { ...silentLog, warn });
    const first = await storage.increment('default:x', MINUTE, 1, MINUTE, 'default');
    const second = await storage.increment('default:x', MINUTE, 1, MINUTE, 'default');
    expect(first).toMatchObject({ isBlocked: false, totalHits: 0 });
    expect(second.isBlocked).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    await storage.increment('default:x', MINUTE, 1, MINUTE, 'default');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('treats an unexpected script reply as an outage, not as a verdict', async () => {
    const run = vi.fn<ScriptRunner>(() => Promise.resolve(['NaN']));
    const storage = new RedisThrottlerStorage(run, silentLog);
    await expect(
      storage.increment('default:y', MINUTE, 1, MINUTE, 'default'),
    ).resolves.toMatchObject({
      isBlocked: false,
    });
  });
});

describe('redisScript', () => {
  it('uses EVALSHA and falls back to EVAL once the server has lost the script', async () => {
    const evalsha = vi.fn(() => Promise.reject(new Error('NOSCRIPT No matching script')));
    const evalScript = vi.fn(() => Promise.resolve([1, 1000, 0, 0]));
    const run = redisScript({ evalsha, eval: evalScript }, THROTTLE_SCRIPT);
    await expect(run(['a', 'b'], [1000, 5, 1000])).resolves.toEqual([1, 1000, 0, 0]);
    expect(evalScript).toHaveBeenCalledWith(THROTTLE_SCRIPT, 2, 'a', 'b', 1000, 5, 1000);
  });

  it('does not retry other failures with EVAL', async () => {
    const evalsha = vi.fn(() =>
      Promise.reject(new Error('READONLY You cannot write against a read only replica')),
    );
    const evalScript = vi.fn();
    const run = redisScript({ evalsha, eval: evalScript }, THROTTLE_SCRIPT);
    await expect(run(['a', 'b'], [1])).rejects.toThrow('READONLY');
    expect(evalScript).not.toHaveBeenCalled();
  });
});
