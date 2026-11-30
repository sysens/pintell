import type { TenderStage } from '@pintell/contracts';
import { gte, lt, type SQL, sql } from 'drizzle-orm';

import {
  isClosedByIssuer,
  isOpenOpportunity,
  isOpportunityNotice,
  notices,
} from '../schema/tenders.js';

/**
 * The notice type upstream gives every contract award notice. Mirrors
 * `AWARD_NOTICE_TYPE` in @pintell/domain/tenders, which this package may not
 * import; the API has a test asserting the two agree.
 */
export const AWARD_NOTICE_TYPE = 'Contract Award';

/**
 * Domain `tenderStage` as SQL; a NULL notice type is informational, never an opportunity.
 *
 * `now` is always compared through a column operator (`gte`/`lt`), never
 * interpolated into a template: drizzle's postgres-js driver disables the
 * timestamp serializers, so a bare `Date` parameter fails at execution time.
 */
export function stageCondition(stage: TenderStage, now: Date): SQL {
  const opportunity = isOpportunityNotice();
  const closedByIssuer = isClosedByIssuer();
  switch (stage) {
    case 'open':
      return isOpenOpportunity(now);
    case 'closed':
      return sql`(${opportunity} and (${lt(notices.deadlineAt, now)} or ${closedByIssuer}))`;
    case 'awarded':
      return sql`${notices.noticeType} = ${AWARD_NOTICE_TYPE}`;
    case 'information':
      return sql`(${notices.noticeType} is null or (${notices.noticeType} <> ${AWARD_NOTICE_TYPE} and not ${opportunity}) or (${opportunity} and ${notices.deadlineAt} is null and not ${closedByIssuer}))`;
  }
}

/** The stage of each row as one SQL expression (facet counts group by it). */
export function stageExpression(now: Date): SQL<TenderStage> {
  const opportunity = isOpportunityNotice();
  return sql<TenderStage>`case
    when ${notices.noticeType} = ${AWARD_NOTICE_TYPE} then 'awarded'
    when ${opportunity} and ${isClosedByIssuer()} then 'closed'
    when ${opportunity} and ${gte(notices.deadlineAt, now)} then 'open'
    when ${opportunity} and ${lt(notices.deadlineAt, now)} then 'closed'
    else 'information' end`;
}
