import type { Page, PageQuery } from '@pintell/contracts';
import { type LimitOffset, pageToOffset } from '@pintell/db';

/**
 * LIMIT/OFFSET for a validated `pageQuerySchema` query. Re-checks the depth cap
 * (`MAX_PAGE`), so a caller that skipped validation fails instead of running the
 * deep scan the cap exists to prevent.
 */
export function toLimitOffset(query: PageQuery): LimitOffset {
  return pageToOffset(query);
}

export interface PageTotal {
  readonly total: number;
  /** True when the count came from the planner (`estimateRowCount`), not COUNT(*). */
  readonly isEstimate: boolean;
}

/** The numbered-page envelope (`pageSchema(item)`) every list endpoint returns. */
export function buildPage<Item>(items: Item[], query: PageQuery, total: PageTotal): Page<Item> {
  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    // A page can never report fewer rows than it holds, even if an estimate
    // lags. An empty page holds none: one requested past the end says nothing
    // about how many rows there are (page 999 of 218 results reported 4,980).
    total:
      items.length === 0
        ? total.total
        : Math.max(total.total, (query.page - 1) * query.pageSize + items.length),
    totalIsEstimate: total.isEstimate,
  };
}
