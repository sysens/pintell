import type { Database } from '@pintell/db';
import { AnswerCache } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobResult } from '../../runtime/handler.js';

export interface CacheSweep {
  /** Entries past their expiry. */
  readonly expired: number;
  /** The oldest entries beyond the cache's size cap. */
  readonly pruned: number;
}

export abstract class AnswerCacheStore {
  abstract sweep(): Promise<CacheSweep>;
}

/**
 * The cache's own sweep (`AnswerCache.sweep` in @pintell/search), so expiry
 * and the size cap are decided in one place for the API's opportunistic
 * sweep and this hourly one.
 */
@Injectable()
export class DrizzleAnswerCacheStore extends AnswerCacheStore {
  readonly #cache: AnswerCache;

  constructor(@Inject(DATABASE) db: Database, clock: Clock) {
    super();
    this.#cache = new AnswerCache(db, { now: () => clock.now() });
  }

  sweep(): Promise<CacheSweep> {
    return this.#cache.sweep();
  }
}

/**
 * Removes expired semantic-cache answers and the oldest beyond the cap
 * (L-37). Reads already ignore expired rows; this reclaims the space and
 * keeps the vector index small.
 */
@Injectable()
export class ExpireAnswerCacheHandler {
  constructor(private readonly store: AnswerCacheStore) {}

  async handle(): Promise<JobResult> {
    const swept = await this.store.sweep();
    return { expired: swept.expired, pruned: swept.pruned };
  }
}
