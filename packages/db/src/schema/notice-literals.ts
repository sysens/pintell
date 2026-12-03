import {
  ISSUER_CLOSED_NOTICE_STATUSES,
  NOT_YET_OPEN_NOTICE_STATUSES,
  OPPORTUNITY_NOTICE_TYPES,
} from '@pintell/contracts';
import { sql } from 'drizzle-orm';

/** The contracts' notice type and status lists as literal SQL lists, for `notices` predicates. */

function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * The opportunity notice types (`OPPORTUNITY_NOTICE_TYPES`) as a literal SQL
 * list. The partial index on `notices` is only usable when a query states the same
 * predicate with literals: a bound parameter cannot prove the index predicate
 * under a generic prepared-statement plan. Filter open opportunities with
 * `isOpportunityNotice` rather than `inArray`.
 */
export const OPPORTUNITY_TYPES_SQL = sql.raw(
  `(${OPPORTUNITY_NOTICE_TYPES.map(quoteLiteral).join(', ')})`,
);

/** `ISSUER_CLOSED_NOTICE_STATUSES` (lower case) as a literal SQL list. */
export const ISSUER_CLOSED_STATUSES_SQL = sql.raw(
  `(${ISSUER_CLOSED_NOTICE_STATUSES.map(quoteLiteral).join(', ')})`,
);

/** `NOT_YET_OPEN_NOTICE_STATUSES` (lower case) as a literal SQL list. */
export const NOT_YET_OPEN_STATUSES_SQL = sql.raw(
  `(${NOT_YET_OPEN_NOTICE_STATUSES.map(quoteLiteral).join(', ')})`,
);
