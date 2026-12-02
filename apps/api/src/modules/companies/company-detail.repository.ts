import { Injectable } from '@nestjs/common';
import type {
  BidderRole,
  ConsultingSubcategory,
  NoticeSource,
  TenderCategory,
} from '@pintell/contracts';
import type { DatabaseHandle, LimitOffset } from '@pintell/db';
import { awardBidders, contractAwards, notices } from '@pintell/db/schema';
import { and, count, desc, eq, inArray, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { type FirmKeys, firmOf } from './firms.js';

/** One award notice a company appears on, in one role. */
export interface CompanyAwardRecord {
  readonly noticeId: string;
  readonly role: BidderRole;
  readonly jvMembers: readonly string[];
  readonly price: string | null;
  readonly currency: string | null;
  readonly awardDate: string | null;
  readonly contractPrice: string | null;
  readonly awardCurrency: string | null;
  readonly source: NoticeSource;
  readonly title: string | null;
  readonly projectName: string | null;
  readonly country: string | null;
  readonly countries: readonly string[];
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly contactWebUrl: string | null;
}

export interface BreakdownRow {
  readonly dimension: 'category' | 'country' | 'role';
  readonly value: string | null;
  readonly count: number;
}

export interface Appearance {
  readonly name: string;
  readonly country: string | null;
}

export const companyAwardColumns = {
  noticeId: awardBidders.noticeId,
  role: awardBidders.role,
  jvMembers: awardBidders.jvMembers,
  price: awardBidders.price,
  currency: awardBidders.currency,
  awardDate: contractAwards.awardDate,
  contractPrice: contractAwards.contractPrice,
  awardCurrency: contractAwards.currency,
  source: notices.source,
  title: notices.title,
  projectName: notices.projectName,
  country: notices.country,
  countries: notices.countries,
  category: notices.category,
  subcategory: notices.subcategory,
  contactWebUrl: notices.contactWebUrl,
};

function appearances(keys: readonly string[], role: BidderRole | undefined): SQL | undefined {
  return and(
    inArray(awardBidders.nameKey, [...keys]),
    role === undefined ? undefined : eq(awardBidders.role, role),
  );
}

/**
 * One company's page: every award any spelling of it appears on, by role
 * (all reads on `award_bidders_name_key_idx`, with the firm's keys from
 * `firm`).
 */
@Injectable()
export class CompanyDetailRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** The firm a URL's key belongs to and all its spellings' keys. */
  firm(nameKey: string): Promise<FirmKeys> {
    return firmOf(this.database.db, nameKey);
  }

  /** The latest spelling, for a company that appears on awards but never won one. */
  async appearance(keys: readonly string[]): Promise<Appearance | null> {
    const [row] = await this.database.db
      .select({ name: awardBidders.name, country: awardBidders.country })
      .from(awardBidders)
      .where(inArray(awardBidders.nameKey, [...keys]))
      .orderBy(desc(awardBidders.id))
      .limit(1);
    return row ?? null;
  }

  /** Distinct awards per category, country and role, in one round trip. */
  async breakdown(keys: readonly string[]): Promise<BreakdownRow[]> {
    const from = sql`from ${awardBidders} inner join ${notices} on ${notices.id} = ${awardBidders.noticeId} where ${inArray(awardBidders.nameKey, [...keys])}`;
    const counted = sql`count(distinct ${awardBidders.noticeId})::int as count`;
    const rows = await this.database.db.execute<Pick<BreakdownRow, keyof BreakdownRow>>(sql`
      select 'category' as dimension, ${notices.category}::text as value, ${counted} ${from} group by 2
      union all
      select 'country', ${notices.country}, ${counted} ${from} group by 2
      union all
      select 'role', ${awardBidders.role}::text, ${counted} ${from} group by 2
    `);
    return [...rows];
  }

  /** Newest first; a company holding two roles on one award appears once per role. */
  awards(
    keys: readonly string[],
    role: BidderRole | undefined,
    page: LimitOffset,
  ): Promise<CompanyAwardRecord[]> {
    return this.database.db
      .select(companyAwardColumns)
      .from(awardBidders)
      .innerJoin(contractAwards, eq(contractAwards.noticeId, awardBidders.noticeId))
      .innerJoin(notices, eq(notices.id, awardBidders.noticeId))
      .where(appearances(keys, role))
      .orderBy(
        sql`${contractAwards.awardDate} desc nulls last`,
        desc(awardBidders.noticeId),
        awardBidders.role,
      )
      .limit(page.limit)
      .offset(page.offset);
  }

  async awardsCount(keys: readonly string[], role: BidderRole | undefined): Promise<number> {
    const [row] = await this.database.db
      .select({ total: count() })
      .from(awardBidders)
      .where(appearances(keys, role));
    return row?.total ?? 0;
  }
}
