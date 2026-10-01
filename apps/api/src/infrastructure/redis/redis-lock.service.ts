import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ensureError } from '@pintell/contracts';
import type { Redis } from '@pintell/server-kit';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../common/logging/log-sink.js';
import { InjectCacheRedis } from './redis.tokens.js';

const LOCK_PREFIX = 'pintell:lock:';

/** Deletes the lock only if this holder still owns it (its TTL may have run out). */
const RELEASE_SCRIPT = `if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0`;

export type LockOutcome<Value> =
  { readonly status: 'done'; readonly value: Value } | { readonly status: 'busy' };

/**
 * A short cross-replica mutex (`SET NX PX` + owner-checked release) for work that
 * must not run twice at once for the same entity, such as reconciling one Clerk
 * user. It is advisory: when Redis cannot be reached the work runs unlocked and a
 * warning is logged, so only use it for work that is idempotent on its own and
 * merely racy without the lock.
 */
@Injectable()
export class RedisLockService {
  constructor(
    @InjectCacheRedis() private readonly redis: Redis,
    @InjectPinoLogger(RedisLockService.name) private readonly logger: LogSink,
  ) {}

  async runExclusive<Value>(
    name: string,
    ttlMs: number,
    work: () => Promise<Value>,
  ): Promise<LockOutcome<Value>> {
    const key = `${LOCK_PREFIX}${name}`;
    const token = randomUUID();
    let acquired: boolean;
    try {
      acquired = (await this.redis.set(key, token, 'PX', ttlMs, 'NX')) === 'OK';
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), lock: name },
        'lock unavailable; running unlocked',
      );
      return { status: 'done', value: await work() };
    }
    if (!acquired) {
      return { status: 'busy' };
    }
    try {
      return { status: 'done', value: await work() };
    } finally {
      await this.release(key, token, name);
    }
  }

  private async release(key: string, token: string, name: string): Promise<void> {
    try {
      await this.redis.eval(RELEASE_SCRIPT, 1, key, token);
    } catch (error) {
      // The lock expires on its own TTL; nothing is left inconsistent.
      this.logger.warn({ err: ensureError(error), lock: name }, 'lock release failed');
    }
  }
}
