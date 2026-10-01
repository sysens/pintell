import { Inject, Injectable } from '@nestjs/common';
import {
  type TenderAuthorities,
  type TenderAuthoritiesQuery,
  tenderAuthoritiesSchema,
} from '@pintell/contracts';

import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { cacheKeyOf, textOrNull } from '../catalog/wire.js';
import { TenderAuthoritiesRepository } from './tender-authorities.repository.js';

/** Suggestions per request when the caller does not say. */
export const DEFAULT_AUTHORITY_LIMIT = 20;
/** A GROUP BY over every notice, like the facets: each search is kept as long. */
const AUTHORITIES_TTL_SECONDS = 300;

/** `GET /v1/tenders/authorities`: the values the `authority` filter takes, cached, tag `tenders`. */
@Injectable()
export class TenderAuthoritiesService {
  constructor(
    private readonly repository: TenderAuthoritiesRepository,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  authorities(query: TenderAuthoritiesQuery): Promise<TenderAuthorities> {
    // A blank search lists the most frequent authorities; ILIKE ignores case,
    // so every spelling of one search shares a cache entry.
    const q = query.q === undefined || query.q === '' ? undefined : query.q.toLowerCase();
    const limit = query.limit ?? DEFAULT_AUTHORITY_LIMIT;
    return this.cache.getOrLoad(
      {
        namespace: 'tenders:authorities',
        key: cacheKeyOf({ q, limit }),
        ttlSeconds: AUTHORITIES_TTL_SECONDS,
        tags: [CACHE_TAGS.tenders],
        schema: tenderAuthoritiesSchema,
      },
      async () => {
        const rows = await this.repository.search(q, limit);
        return {
          items: rows.flatMap((row) => {
            const value = textOrNull(row.name, 300);
            return value === null ? [] : [{ value, count: row.count, label: null }];
          }),
        };
      },
    );
  }
}
