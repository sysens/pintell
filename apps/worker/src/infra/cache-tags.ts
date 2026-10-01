import { ensureError } from '@pintell/contracts';
import type { Logger } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { LOGGER, REDIS_CACHE } from './tokens.js';

/** Tags the API caches under; a bump makes every entry cached under the tag stale. */
export const CACHE_TAG_NAMES = ['tenders'] as const;
export type CacheTag = (typeof CACHE_TAG_NAMES)[number];

/**
 * Runtime contract with the API: `pintell:cache:tag:<tag>` holds a counter the
 * API folds into the keys of everything it caches under that tag (tender
 * lists, facets, stats). Incrementing it after a write retires those entries
 * at once without a key scan; they then expire on their own TTL.
 */
export function cacheTagKey(tag: CacheTag): string {
  return `pintell:cache:tag:${tag}`;
}

export abstract class CacheTags {
  /**
   * Marks everything cached under `tag` stale. Resolves false (after logging)
   * when Redis refused: the data is already written, and failing the job would
   * repeat the whole upstream walk to retry a cache hint that expires anyway.
   */
  abstract bump(tag: CacheTag): Promise<boolean>;
}

@Injectable()
export class RedisCacheTags extends CacheTags {
  constructor(
    @Inject(REDIS_CACHE) private readonly redis: Redis,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {
    super();
  }

  async bump(tag: CacheTag): Promise<boolean> {
    try {
      await this.redis.incr(cacheTagKey(tag));
      return true;
    } catch (caught) {
      this.logger.warn({ err: ensureError(caught), tag }, 'cache tag bump failed');
      return false;
    }
  }
}
