import { Injectable } from '@nestjs/common';
import type { CompanySort, TenderCategory } from '@pintell/contracts';
import type { DatabaseHandle, LimitOffset } from '@pintell/db';
import { awardBidders, companyAliases, contractAwards, notices } from '@pintell/db/schema';
import { and, eq, isNotNull, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { likePattern } from '../awards/awards.repository.js';
import { bidderAlias, bidderFirm, firmMatches, inFirms, keysOfFirms } from './firms.js';

/** One supplier aggregated over its awarded bids, every spelling of it together. */
export interface CompanyAggregate {
  /** The firm's key (`company_aliases`): the name key of its most printed spelling. */
  readonly nameKey: string;
  /** The spelling on its most recent award. */
  readonly name: string;
  readonly country: string | null;
  readonly wins: number;
  /** Decimal string: USD-priced wins only. */
  readonly totalUsd: string | null;
  readonly usdAwards: number;
  readonly firstAwardDate: string | null;
  readonly latestAwardDate: string | null;
}

export interface CompanyWebsite {
  readonly nameKey: string;
  readonly website: string | null;
  readonly websiteSource: string | null;
}

export interface CompanyListFilters {
  /** `companyNameKey(q)`, matched against every spelling of a firm; '' matches nothing. */
  readonly nameKey?: string | undefined;
  readonly country?: string | undefined;
  readonly category?: TenderCategory | undefined;
}

const isUsd = sql`upper(${awardBidders.currency}) = 'USD'`;
const winsExpr = sql<number>`count(distinct ${awardBidders.noticeId})::int`;
const latestExpr = sql<string | null>`max(${contractAwards.awardDate})::text`;
const totalUsdExpr = sql<string | null>`(sum(${awardBidders.price}) filter (where ${isUsd}))::text`;

const aggregateColumns = {
  nameKey: bidderFirm,
  name: sql<string>`(array_agg(${awardBidders.name} order by ${contractAwards.awardDate} desc nulls last, ${awardBidders.id} desc))[1]`,
  country: sql<
    string | null
  >`(array_agg(${awardBidders.country} order by ${contractAwards.awardDate} desc nulls last) filter (where ${awardBidders.country} is not null))[1]`,
  wins: winsExpr,
  totalUsd: totalUsdExpr,
  usdAwards: sql<number>`(count(distinct ${awardBidders.noticeId}) filter (where ${isUsd} and ${awardBidders.price} is not null))::int`,
  firstAwardDate: sql<string | null>`min(${contractAwards.awardDate})::text`,
  latestAwardDate: latestExpr,
};

/**
 * The only orders a client may ask for (legacy `ALLOWED_ORDERING`): a crafted
 * `sort` can never reach an arbitrary column. Each ends on the name key so
 * page boundaries are stable.
 */
export const COMPANY_ORDERS: Readonly<Record<CompanySort, readonly SQL[]>> = {
  wins: [sql`${winsExpr} desc`, sql`${latestExpr} desc nulls last`, bidderFirm],
  latest: [sql`${latestExpr} desc nulls last`, bidderFirm],
  value: [sql`${totalUsdExpr}::numeric desc nulls last`, bidderFirm],
  name: [bidderFirm],
};

/**
 * Which awarded bids a roster counts. Filters narrow the *awards* counted, so
 * `category=construction` answers "who wins construction work" rather than
 * "who has ever won anything" (legacy `company_rows`).
 */
export function companyListWhere(filters: CompanyListFilters): SQL {
  const conditions: SQL[] = [eq(awardBidders.role, 'awarded')];
  if (filters.nameKey !== undefined) {
    conditions.push(
      filters.nameKey === '' ? sql`false` : firmMatches(bidderFirm, likePattern(filters.nameKey)),
    );
  }
  if (filters.country !== undefined) {
    conditions.push(sql`upper(${awardBidders.country}) = ${filters.country.trim().toUpperCase()}`);
  }
  if (filters.category !== undefined) {
    conditions.push(
      sql`exists (select 1 from ${notices} where ${notices.id} = ${awardBidders.noticeId} and ${notices.category} = ${filters.category})`,
    );
  }
  return and(...conditions) ?? sql`true`;
}

/**
 * Companies are `award_bidders` rows grouped by firm: the `name_key` (the
 * domain's `companyNameKey`) unless `company_aliases` names another key's
 * firm for it, joined to their award for its date. There is no company table
 * upstream: the names printed on the awards are the only identity a supplier
 * has, and `mergeFirms` decides which of them are one firm.
 */
@Injectable()
export class CompaniesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  page(
    filters: CompanyListFilters,
    sort: CompanySort,
    page: LimitOffset,
  ): Promise<CompanyAggregate[]> {
    return this.database.db
      .select(aggregateColumns)
      .from(awardBidders)
      .innerJoin(contractAwards, eq(contractAwards.noticeId, awardBidders.noticeId))
      .leftJoin(companyAliases, bidderAlias)
      .where(companyListWhere(filters))
      .groupBy(bidderFirm)
      .orderBy(...COMPANY_ORDERS[sort])
      .limit(page.limit)
      .offset(page.offset);
  }

  async count(filters: CompanyListFilters): Promise<number> {
    const [row] = await this.database.db
      .select({ total: sql<number>`count(distinct ${bidderFirm})::int` })
      .from(awardBidders)
      .leftJoin(companyAliases, bidderAlias)
      .where(companyListWhere(filters));
    return row?.total ?? 0;
  }

  /** Whole-record aggregates for the given firms (partners, detail), one query. */
  async byKeys(firmKeys: readonly string[]): Promise<CompanyAggregate[]> {
    if (firmKeys.length === 0) {
      return [];
    }
    return this.database.db
      .select(aggregateColumns)
      .from(awardBidders)
      .innerJoin(contractAwards, eq(contractAwards.noticeId, awardBidders.noticeId))
      .leftJoin(companyAliases, bidderAlias)
      .where(and(eq(awardBidders.role, 'awarded'), inFirms(awardBidders.nameKey, firmKeys)))
      .groupBy(bidderFirm);
  }

  /** Every name key spelled for each firm, the firm's own first. */
  keysOfFirms(firmKeys: readonly string[]): Promise<Map<string, string[]>> {
    return keysOfFirms(this.database.db, firmKeys);
  }

  /**
   * The most recent enriched website per firm, from any of its spellings.
   * Enrichment writes to the award's winner columns, keyed by
   * `supplier_name_key` (indexed).
   */
  async websites(firmKeys: readonly string[]): Promise<CompanyWebsite[]> {
    if (firmKeys.length === 0) {
      return [];
    }
    const supplierFirm = sql<string>`coalesce(${companyAliases.firmKey}, ${contractAwards.supplierNameKey})`;
    return this.database.db
      .selectDistinctOn([supplierFirm], {
        nameKey: supplierFirm,
        website: contractAwards.supplierWebsite,
        websiteSource: contractAwards.supplierWebsiteSource,
      })
      .from(contractAwards)
      .leftJoin(companyAliases, eq(companyAliases.nameKey, contractAwards.supplierNameKey))
      .where(
        and(
          inFirms(contractAwards.supplierNameKey, firmKeys),
          isNotNull(contractAwards.supplierWebsite),
        ),
      )
      .orderBy(supplierFirm, sql`${contractAwards.awardDate} desc nulls last`);
  }
}
