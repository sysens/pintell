import type { TenderSort } from '@pintell/contracts';
import { type SQL, sql } from 'drizzle-orm';

import { projects } from '../schema/projects.js';
import { noticeListOrder, notices } from '../schema/tenders.js';
import { namedFirst, noticeSearchQuery } from './tender-search.js';

/**
 * ORDER BY for a tender list. Without `sort`: relevance when `q` is present,
 * otherwise newest first. Each order has one fixed direction and ends on the
 * id, so page boundaries are stable:
 *
 * - `relevance`: a notice the search names by id, then `ts_rank_cd` over the
 *   stored vector (only computed when `q` is present — ranking without a query
 *   is meaningless and costs a pass over every row), then newest first;
 * - `published`: `noticeListOrder()` — read in index order;
 * - `deadline`: soonest first on the resolved instant, undated last
 *   (`notices_deadline_at_idx` order);
 * - `value`: parent project financing, largest first. The caller must LEFT JOIN
 *   `projects` on `projects.id = notices.project_id`.
 */
export function tenderOrderBy(sort: TenderSort | undefined, q: string | undefined): SQL[] {
  const effective = sort ?? (q === undefined ? 'published' : 'relevance');
  switch (effective) {
    case 'relevance':
      return q === undefined ? noticeListOrder() : relevanceOrder(q);
    case 'published':
      return noticeListOrder();
    case 'deadline':
      return [sql`${notices.deadlineAt} asc nulls last`, sql`${notices.id} desc`];
    case 'value':
      return [sql`${projects.totalAmountUsd} desc nulls last`, ...noticeListOrder()];
  }
}

function relevanceOrder(q: string): SQL[] {
  const named = namedFirst(q);
  return [
    ...(named === null ? [] : [named]),
    sql`ts_rank_cd(${notices.searchVector}, ${noticeSearchQuery(q)}) desc`,
    ...noticeListOrder(),
  ];
}
