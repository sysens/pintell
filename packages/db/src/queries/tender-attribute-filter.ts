import type { TenderEligibility, TenderStatus } from '@pintell/contracts';
import { eq, or, type SQL, sql } from 'drizzle-orm';

import { fxRates } from '../schema/ingest.js';
import { notices } from '../schema/tenders.js';
import { stageCondition } from './tender-stage.js';

/**
 * The notice-attribute part of `TenderFilterInput`: where the opportunity
 * stands, who may respond, its language, its contracting authority and its
 * own budget.
 */
export interface AttributeFilterInput {
  readonly status?: readonly TenderStatus[] | undefined;
  readonly eligibility?: TenderEligibility | undefined;
  readonly language?: readonly string[] | undefined;
  readonly authority?: readonly string[] | undefined;
  readonly budgetMin?: number | undefined;
  readonly budgetMax?: number | undefined;
}

/**
 * One status as SQL. The two early statuses read the opportunity model's kind
 * (a `potential` project in preparation, an `upcoming` announced procurement);
 * the invitation's own life is the stage, exactly as the `stage` filter reads it.
 */
export function statusCondition(status: TenderStatus, now: Date): SQL {
  switch (status) {
    case 'pipeline':
      return eq(notices.opportunityKind, 'potential');
    case 'forecast':
      return eq(notices.opportunityKind, 'upcoming');
    case 'open':
    case 'closed':
    case 'awarded':
      return stageCondition(status, now);
  }
}

/**
 * Only a consulting notice names its audience, so an `organisation` is
 * anything not reserved for an individual: firms, undetermined audiences and
 * every goods, works or non-consulting notice.
 */
function eligibilityCondition(eligibility: TenderEligibility): SQL {
  switch (eligibility) {
    case 'individual':
      return eq(notices.consultingAudience, 'individual');
    case 'organisation':
      return sql`${notices.consultingAudience} is distinct from 'individual'`;
  }
}

/** Trimmed, lower-cased and deduplicated, or undefined for no values. */
function folded(values: readonly string[] | undefined): string[] | undefined {
  const unique = [...new Set((values ?? []).map((value) => value.trim().toLowerCase()))];
  return unique.length === 0 ? undefined : unique;
}

/**
 * The notice's own budget in US dollars, or NULL when it states none or its
 * currency has no stored rate. Converted at the latest ECB rate
 * (`fx_rates.units_per_usd`, read newest first along the primary key), so a
 * figure is never compared across currencies. The CASE keeps the rate lookup
 * off notices without a budget and off dollar budgets.
 */
export function budgetUsd(): SQL<string | null> {
  const latestRate = sql`(select ${fxRates.unitsPerUsd} from ${fxRates} where ${fxRates.currency} = ${notices.currency} order by ${fxRates.rateDate} desc limit 1)`;
  return sql<
    string | null
  >`(case when ${notices.estimatedValue} is null then null when ${notices.currency} = 'USD' then ${notices.estimatedValue} else ${notices.estimatedValue} / ${latestRate} end)`;
}

/**
 * Both bounds as one closed range, a missing bound left open. PostgreSQL
 * rewrites BETWEEN into two comparisons and would look the rate up twice per
 * notice; range containment evaluates the budget once.
 */
function budgetCondition(min: number | undefined, max: number | undefined): SQL | undefined {
  if (min === undefined && max === undefined) {
    return undefined;
  }
  const bound = (value: number | undefined) => (value === undefined ? null : String(value));
  return sql`numrange(${bound(min)}, ${bound(max)}, '[]') @> ${budgetUsd()}`;
}

/**
 * The attribute filters as SQL conditions, to be ANDed with the rest:
 *
 * - `status` values combine with OR (`statusCondition`);
 * - `eligibility` reads `consulting_audience` (`eligibilityCondition`);
 * - `language` and `authority` match whole values case-insensitively, the
 *   authority on the trimmed contact organisation `GET /tenders/authorities` lists;
 * - `budgetMin`/`budgetMax` bound `budgetUsd()`, which a notice without a
 *   budget, or in a currency without a rate, never satisfies.
 */
export function attributeConditions(filters: AttributeFilterInput, now: Date): SQL[] {
  const languages = folded(filters.language);
  const authorities = folded(filters.authority);
  const conditions: (SQL | undefined)[] = [
    filters.status === undefined || filters.status.length === 0
      ? undefined
      : or(...filters.status.map((status) => statusCondition(status, now))),
    filters.eligibility === undefined ? undefined : eligibilityCondition(filters.eligibility),
    languages === undefined ? undefined : sql`lower(${notices.noticeLanguage}) in ${languages}`,
    authorities === undefined
      ? undefined
      : sql`lower(btrim(${notices.contactOrganization})) in ${authorities}`,
    budgetCondition(filters.budgetMin, filters.budgetMax),
  ];
  return conditions.filter((condition): condition is SQL => condition !== undefined);
}
