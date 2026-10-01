import { Injectable } from '@nestjs/common';
import type { CompanySort, TenderCategory } from '@pintell/contracts';
import type { DatabaseHandle, LimitOffset } from '@pintell/db';
import { awardBidders, contractAwards, notices } from '@pintell/db/schema';
import { and, eq, inArray, isNotNull, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { likePattern } from '../awards/awards.repository.js';

/** One supplier aggregated over its awarded bids. */
export interface CompanyAggregate {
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
  /** `companyNameKey(q)`; '' matches nothing. */
  readonly nameKey?: string | undefined;
  readonly country?: string | undefined;
  readonly category?: TenderCategory | undefined;
}

const isUsd = sql`upper(${awardBidders.currency}) = 'USD'`;
const winsExpr = sql<number>`count(distinct ${awardBidders.noticeId})::int`;
const latestExpr = sql<string | null>`max(${contractAwards.awardDate})::text`;
const totalUsdExpr = sql<string | null>`(sum(${awardBidders.price}) filter (where ${isUsd}))::text`;

const aggregateColumns = {
  nameKey: awardBidders.nameKey,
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
  wins: [sql`${winsExpr} desc`, sql`${latestExpr} desc nulls last`, sql`${awardBidders.nameKey}`],
  latest: [sql`${latestExpr} desc nulls last`, sql`${awardBidders.nameKey}`],
  value: [sql`${totalUsdExpr}::numeric desc nulls last`, sql`${awardBidders.nameKey}`],
  name: [sql`${awardBidders.nameKey}`],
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
      filters.nameKey === ''
        ? sql`false`
        : sql`${awardBidders.nameKey} like ${likePattern(filters.nameKey)}`,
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
 * Companies are `award_bidders` rows grouped by `name_key` (the domain's
 * conservative `companyNameKey`), joined to their award for its date. There
 * is no company table upstream: the name printed on the award is the only
 * identity a supplier has.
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
      .where(companyListWhere(filters))
      .groupBy(awardBidders.nameKey)
      .orderBy(...COMPANY_ORDERS[sort])
      .limit(page.limit)
      .offset(page.offset);
  }

  async count(filters: CompanyListFilters): Promise<number> {
    const [row] = await this.database.db
      .select({ total: sql<number>`count(distinct ${awardBidders.nameKey})::int` })
      .from(awardBidders)
      .where(companyListWhere(filters));
    return row?.total ?? 0;
  }

  /** Whole-record aggregates for the given companies (partners, detail), one query. */
  async byKeys(keys: readonly string[]): Promise<CompanyAggregate[]> {
    if (keys.length === 0) {
      return [];
    }
    return this.database.db
      .select(aggregateColumns)
      .from(awardBidders)
      .innerJoin(contractAwards, eq(contractAwards.noticeId, awardBidders.noticeId))
      .where(and(eq(awardBidders.role, 'awarded'), inArray(awardBidders.nameKey, [...keys])))
      .groupBy(awardBidders.nameKey);
  }

  /**
   * The most recent enriched website per company. Enrichment writes to the
   * award's winner columns, keyed by `supplier_name_key` (indexed).
   */
  async websites(keys: readonly string[]): Promise<CompanyWebsite[]> {
    if (keys.length === 0) {
      return [];
    }
    const rows = await this.database.db
      .selectDistinctOn([contractAwards.supplierNameKey], {
        nameKey: contractAwards.supplierNameKey,
        website: contractAwards.supplierWebsite,
        websiteSource: contractAwards.supplierWebsiteSource,
      })
      .from(contractAwards)
      .where(
        and(
          inArray(contractAwards.supplierNameKey, [...keys]),
          isNotNull(contractAwards.supplierWebsite),
        ),
      )
      .orderBy(contractAwards.supplierNameKey, sql`${contractAwards.awardDate} desc nulls last`);
    return rows.flatMap((row) => (row.nameKey === null ? [] : [{ ...row, nameKey: row.nameKey }]));
  }
}
