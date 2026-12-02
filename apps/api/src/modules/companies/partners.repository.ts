import { Injectable } from '@nestjs/common';
import {
  bidderRoleSchema,
  type ConsultingSubcategory,
  consultingSubcategorySchema,
  noticeSourceSchema,
  type TenderCategory,
  tenderCategorySchema,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { awardBidders, companyAliases, contractAwards, notices } from '@pintell/db/schema';
import { and, arrayOverlaps, eq, ne, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import type { CompanyAwardRecord } from './company-detail.repository.js';
import { bidderAlias, bidderFirm } from './firms.js';

/**
 * Ranking constants of the JV partner suggestions (L-63). A suggestion is a
 * company that won work in the tender's line of work inside its region; the
 * score sums its qualifying wins, each weighted by where and when it was won:
 *
 * - `SAME_COUNTRY_WEIGHT` 2 vs `REGION_WEIGHT` 1: what a partner brings to a
 *   joint venture is local presence — registration, staff, and a record with
 *   the same borrower and its procurement unit — so a win in the tender's own
 *   country counts double a win elsewhere in its focus group.
 * - `HALF_LIFE_DAYS` (three years): a win counts half after three years and a
 *   quarter after six. Bank projects run five to seven years and a firm's
 *   team turns over within that, so an old win says less about who it can
 *   field today; it never drops to zero, because a thin archive (most
 *   winners appear once) cannot afford to discard evidence.
 * - `UNDATED_AGE_DAYS`: a win with neither award nor notice date is scored as
 *   ten years old — kept, but never ahead of a dated one.
 *
 * Ties break on the most recent win, then on the firm key (stable pages).
 * A firm is every spelling of it (`company_aliases`), counted once.
 */
export const PARTNER_RANKING = {
  SAME_COUNTRY_WEIGHT: 2,
  REGION_WEIGHT: 1,
  HALF_LIFE_DAYS: 1096,
  UNDATED_AGE_DAYS: 3650,
  EVIDENCE_PER_COMPANY: 5,
} as const;

/** What a tender's partners must have won: its line of work, in its region. */
export interface PartnerScope {
  readonly tenderId: string;
  readonly category: TenderCategory;
  /** Required inside Consulting (its sub-direction is the line of work). */
  readonly subcategory: ConsultingSubcategory | null;
  /** The tender's own countries, canonical spelling. */
  readonly countries: readonly string[];
  /** The countries plus every member of a focus group they belong to. */
  readonly region: readonly string[];
}

export interface PartnerCandidate {
  readonly nameKey: string;
  readonly sameCategoryWins: number;
  readonly sameCountryWins: number;
  readonly score: number;
}

const literal = (value: number): SQL => sql.raw(String(value));

function scopeWhere(scope: PartnerScope): SQL {
  const where = and(
    eq(awardBidders.role, 'awarded'),
    eq(notices.category, scope.category),
    scope.subcategory === null ? undefined : eq(notices.subcategory, scope.subcategory),
    arrayOverlaps(notices.countries, [...scope.region]),
    ne(awardBidders.noticeId, scope.tenderId),
  );
  return where ?? sql`true`;
}

function sameCountry(scope: PartnerScope): SQL {
  return arrayOverlaps(notices.countries, [...scope.countries]);
}

/** Σ weight × 0.5^(age / half-life), `today` as `YYYY-MM-DD`. */
export function partnerScore(scope: PartnerScope, today: string): SQL<number> {
  const { SAME_COUNTRY_WEIGHT, REGION_WEIGHT, HALF_LIFE_DAYS, UNDATED_AGE_DAYS } = PARTNER_RANKING;
  const age = sql`greatest(0, ${today}::date - coalesce(${contractAwards.awardDate}, ${notices.noticeDate}, ${today}::date - ${literal(UNDATED_AGE_DAYS)}))`;
  const weight = sql`(case when ${sameCountry(scope)} then ${literal(SAME_COUNTRY_WEIGHT)} else ${literal(REGION_WEIGHT)} end)`;
  return sql<number>`sum(${weight} * power(0.5, ${age}::float8 / ${literal(HALF_LIFE_DAYS)}))::float8`;
}

const evidenceRowSchema = z.object({
  nameKey: z.string(),
  noticeId: z.string(),
  role: bidderRoleSchema,
  jvMembers: z.array(z.string()),
  price: z.string().nullable(),
  currency: z.string().nullable(),
  awardDate: z.string().nullable(),
  contractPrice: z.string().nullable(),
  awardCurrency: z.string().nullable(),
  source: noticeSourceSchema,
  title: z.string().nullable(),
  projectName: z.string().nullable(),
  country: z.string().nullable(),
  countries: z.array(z.string()),
  category: tenderCategorySchema,
  subcategory: consultingSubcategorySchema.nullable(),
  contactWebUrl: z.string().nullable(),
});

export type EvidenceRecord = CompanyAwardRecord & { readonly nameKey: string };

@Injectable()
export class PartnersRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** The best-ranked companies, one aggregate over the tender's category slice. */
  candidates(scope: PartnerScope, today: string, limit: number): Promise<PartnerCandidate[]> {
    const score = partnerScore(scope, today);
    return this.database.db
      .select({
        nameKey: bidderFirm,
        sameCategoryWins: sql<number>`count(distinct ${awardBidders.noticeId})::int`,
        sameCountryWins: sql<number>`(count(distinct ${awardBidders.noticeId}) filter (where ${sameCountry(scope)}))::int`,
        score,
      })
      .from(awardBidders)
      .innerJoin(contractAwards, eq(contractAwards.noticeId, awardBidders.noticeId))
      .innerJoin(notices, eq(notices.id, awardBidders.noticeId))
      .leftJoin(companyAliases, bidderAlias)
      .where(scopeWhere(scope))
      .groupBy(bidderFirm)
      .orderBy(
        sql`${score} desc`,
        sql`max(coalesce(${contractAwards.awardDate}, ${notices.noticeDate})) desc nulls last`,
        bidderFirm,
      )
      .limit(limit);
  }

  /**
   * The wins each suggestion rests on — same country first, then newest —
   * capped per company, for every company in one query (a lateral join per
   * firm on `award_bidders_name_key_idx`, its own key or a key aliased to it,
   * never a query per company).
   */
  async evidence(scope: PartnerScope, keys: readonly string[]): Promise<EvidenceRecord[]> {
    if (keys.length === 0) {
      return [];
    }
    const list = sql.join(
      keys.map((key) => sql`${key}`),
      sql`, `,
    );
    const rows = await this.database.db.execute(sql`
      select k.name_key as "nameKey", w.* from unnest(array[${list}]::text[]) as k(name_key)
      cross join lateral (
        select ${awardBidders.noticeId} as "noticeId", ${awardBidders.role}::text as "role",
          ${awardBidders.jvMembers} as "jvMembers", ${awardBidders.price}::text as "price",
          ${awardBidders.currency} as "currency", ${contractAwards.awardDate}::text as "awardDate",
          ${contractAwards.contractPrice}::text as "contractPrice",
          ${contractAwards.currency} as "awardCurrency", ${notices.source}::text as "source",
          ${notices.title} as "title", ${notices.projectName} as "projectName",
          ${notices.country} as "country", ${notices.countries} as "countries",
          ${notices.category}::text as "category", ${notices.subcategory}::text as "subcategory",
          ${notices.contactWebUrl} as "contactWebUrl"
        from ${awardBidders}
        inner join ${contractAwards} on ${contractAwards.noticeId} = ${awardBidders.noticeId}
        inner join ${notices} on ${notices.id} = ${awardBidders.noticeId}
        where (${awardBidders.nameKey} = k.name_key or ${awardBidders.nameKey} in (
          select ${companyAliases.nameKey} from ${companyAliases} where ${companyAliases.firmKey} = k.name_key
        )) and ${scopeWhere(scope)}
        order by ${sameCountry(scope)} desc, ${contractAwards.awardDate} desc nulls last,
          ${awardBidders.noticeId} desc
        limit ${literal(PARTNER_RANKING.EVIDENCE_PER_COMPANY)}
      ) as w
    `);
    // Raw rows cross a boundary like any other: enum columns come back as text,
    // and a row that fails here is a schema drift worth a loud 500.
    return evidenceRowSchema.array().parse([...rows]);
  }
}
