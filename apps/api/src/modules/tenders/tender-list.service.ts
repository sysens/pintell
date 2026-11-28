import { Inject, Injectable } from '@nestjs/common';
import {
  type TenderListQuery,
  type TenderListResponse,
  tenderListItemSchema,
} from '@pintell/contracts';
import { tenderFilterWhere, tenderOrderBy } from '@pintell/db';
import type { SQL } from 'drizzle-orm';
import { z } from 'zod';

import { buildPage, type PageTotal, toLimitOffset } from '../../common/http/pagination.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { toTenderListItem, withCurrentStage } from '../catalog/notice-list.js';
import { cacheKeyOf } from '../catalog/wire.js';
import { resolveTenderFilters, tenderListSort } from './tender-filters.js';

/**
 * A page is the same for every caller, so it is shared through Redis for as
 * long as the edge would keep it; the stage is re-derived on the way out, so a
 * tender closing inside that minute is not shown as open.
 */
const PAGE_TTL_SECONDS = 60;
/** COUNT(*) under a filter set is the expensive half of a page; one count per filter hash. */
const COUNT_TTL_SECONDS = 300;
const TAGS = [CACHE_TAGS.tenders] as const;
/** The archive size from which its unfiltered total is the planner's estimate, not a count. */
const ESTIMATE_FROM_ROWS = 250_000;

const pageTotalSchema = z.object({
  total: z.number().int().nonnegative(),
  isEstimate: z.boolean(),
});

/** `GET /v1/tenders` (L-57): filters, orders, numbered pages capped at MAX_PAGE. */
@Injectable()
export class TenderListService {
  constructor(
    private readonly catalog: NoticeCatalogRepository,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  async list(query: TenderListQuery, now: Date = new Date()): Promise<TenderListResponse> {
    const { page, pageSize, sort, ...filters } = query;
    const where = tenderFilterWhere(resolveTenderFilters(filters), now);
    const [items, total] = await Promise.all([
      this.cache.getOrLoad(
        {
          namespace: 'tenders:list',
          key: cacheKeyOf(query),
          ttlSeconds: PAGE_TTL_SECONDS,
          tags: TAGS,
          schema: z.array(tenderListItemSchema),
        },
        async () => {
          const rows = await this.catalog.listRows(
            where,
            tenderOrderBy(tenderListSort(sort, filters.view), filters.q),
            toLimitOffset({ page, pageSize }),
          );
          return rows.map((row) => toTenderListItem(row, now));
        },
      ),
      this.cache.getOrLoad(
        {
          namespace: 'tenders:count',
          key: cacheKeyOf(filters),
          ttlSeconds: COUNT_TTL_SECONDS,
          tags: TAGS,
          schema: pageTotalSchema,
        },
        () => this.total(where),
      ),
    ]);
    return buildPage(
      items.map((item) => withCurrentStage(item, now)),
      { page, pageSize },
      total,
    );
  }

  /**
   * The unfiltered archive is counted from the planner's estimate (reported
   * as such) once it is large: COUNT(*) over every notice to print one number
   * is the scan the estimate exists to avoid. Below `ESTIMATE_FROM_ROWS` that
   * scan takes milliseconds and the exact figure agrees with the "notices
   * mirrored" tile beside it (31,568 against "about 30,968" on 2026-11-26).
   * Filtered sets are always counted exactly.
   */
  private async total(where: SQL | undefined): Promise<PageTotal> {
    if (where === undefined) {
      const estimate = await this.catalog.estimateTotal();
      if (estimate !== null && estimate >= ESTIMATE_FROM_ROWS) {
        return { total: estimate, isEstimate: true };
      }
    }
    return { total: await this.catalog.count(where), isEstimate: false };
  }
}
