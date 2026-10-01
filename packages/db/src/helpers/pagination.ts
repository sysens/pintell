import { MAX_PAGE, MAX_PAGE_SIZE, type PageQuery } from '@pintell/contracts';

export interface LimitOffset {
  limit: number;
  offset: number;
}

/**
 * Converts a validated numbered-page query into LIMIT/OFFSET.
 *
 * The query is expected to have passed `pageQuerySchema`; this re-checks the
 * bounds anyway, because an offset past MAX_PAGE is exactly the deep scan the
 * cap exists to prevent (rewrite decision R11) and a caller that skipped
 * validation must fail loudly rather than run it.
 */
export function pageToOffset(query: PageQuery): LimitOffset {
  const { page, pageSize } = query;
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) {
    throw new RangeError(`page must be an integer in [1, ${MAX_PAGE}], got ${page}`);
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    throw new RangeError(`pageSize must be an integer in [1, ${MAX_PAGE_SIZE}], got ${pageSize}`);
  }
  return { limit: pageSize, offset: (page - 1) * pageSize };
}
