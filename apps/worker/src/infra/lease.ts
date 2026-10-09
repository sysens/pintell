import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { z } from 'zod';

import { REDIS_QUEUE } from './tokens.js';

/**
 * A short, renewable exclusive lease. Short rather than a long lock: a holder
 * killed by a restart or an OOM never releases, and a long hold would stall
 * every later holder until it expired; a lease frees itself within its TTL.
 */
export abstract class LeaseStore {
  /** A token proving ownership, or null when someone else holds the lease. */
  abstract acquire(key: string, ttlMs: number): Promise<string | null>;
  /** Extends the lease; false when it expired and was taken meanwhile. */
  abstract renew(key: string, token: string, ttlMs: number): Promise<boolean>;
  /** Releases the lease if still owned by `token`; never deletes someone else's. */
  abstract release(key: string, token: string): Promise<void>;
}

/** Leases live under their own prefix, apart from BullMQ's `pintell:<queue>:` keys. */
export function leaseKey(key: string): string {
  return `pintell:lease:${key}`;
}

// Compare-and-act in one round trip: between a GET and a separate PEXPIRE/DEL
// the lease could expire and be taken by another worker.
const RENEW_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end";
const RELEASE_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

const scriptReplySchema = z.number().int();

@Injectable()
export class RedisLeaseStore extends LeaseStore {
  constructor(@Inject(REDIS_QUEUE) private readonly redis: Redis) {
    super();
  }

  async acquire(key: string, ttlMs: number): Promise<string | null> {
    const token = randomUUID();
    const reply = await this.redis.set(leaseKey(key), token, 'PX', ttlMs, 'NX');
    return reply === 'OK' ? token : null;
  }

  async renew(key: string, token: string, ttlMs: number): Promise<boolean> {
    const reply = await this.redis.eval(RENEW_SCRIPT, 1, leaseKey(key), token, ttlMs);
    return scriptReplySchema.parse(reply) === 1;
  }

  async release(key: string, token: string): Promise<void> {
    const reply = await this.redis.eval(RELEASE_SCRIPT, 1, leaseKey(key), token);
    scriptReplySchema.parse(reply);
  }
}

export type LeaseOutcome<T> = { readonly held: false } | { readonly held: true; readonly value: T };

/** Where a held lease reports trouble; a job's pino logger is one. */
export interface LeaseLog {
  warn(fields: object, message: string): void;
}

/**
 * Runs `work` while holding the lease `key`, renewed every third of its TTL so
 * a long walk keeps it while a dead holder still frees it within one TTL.
 * `{ held: false }` when another holder has it. A renewal that finds the
 * lease taken is logged, not thrown: the work is already half done, and the
 * worst outcome is the overlap the lease exists to make rare.
 */
export async function withLease<T>(
  leases: LeaseStore,
  lease: { readonly key: string; readonly ttlMs: number },
  log: LeaseLog,
  work: () => Promise<T>,
): Promise<LeaseOutcome<T>> {
  const token = await leases.acquire(lease.key, lease.ttlMs);
  if (token === null) {
    return { held: false };
  }
  let renewal: Promise<void> = Promise.resolve();
  const timer = setInterval(
    () => {
      renewal = leases.renew(lease.key, token, lease.ttlMs).then(
        (kept) => {
          if (!kept) {
            clearInterval(timer);
            log.warn({ lease: lease.key }, 'lease lost to another holder; finishing anyway');
          }
        },
        (error: Error) => {
          log.warn({ err: error, lease: lease.key }, 'lease renewal failed; retrying');
        },
      );
    },
    Math.max(1000, Math.floor(lease.ttlMs / 3)),
  );
  timer.unref();
  try {
    return { held: true, value: await work() };
  } finally {
    clearInterval(timer);
    await renewal;
    // A release that cannot reach Redis is left to the TTL: it must not hide the work's outcome.
    await leases.release(lease.key, token).catch((error: Error) => {
      log.warn({ err: error, lease: lease.key }, 'lease release failed; it expires on its own');
    });
  }
}
