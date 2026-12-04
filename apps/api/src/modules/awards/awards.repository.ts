import { Injectable } from '@nestjs/common';
import type {
  BidderRole,
  ConsultingSubcategory,
  NoticeSource,
  TenderCategory,
} from '@pintell/contracts';
import type { DatabaseHandle, LimitOffset } from '@pintell/db';
import { awardBidders, chunks, companyAliases, contractAwards, notices } from '@pintell/db/schema';
import {
  and,
  arrayOverlaps,
  asc,
  count,
  eq,
  inArray,
  isNotNull,
  isNull,
  type SQL,
  sql,
} from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { bidderAlias, bidderFirm, firmMatches } from '../companies/firms.js';

/** One award notice with the notice columns its feed row shows. */
export interface AwardRecord {
  readonly noticeId: string;
  readonly source: NoticeSource;
  readonly title: string | null;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly country: string | null;
  readonly countries: readonly string[];
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly contactWebUrl: string | null;
  readonly awardDate: string | null;
  readonly contractDuration: string | null;
  readonly currency: string | null;
  readonly contractPrice: string | null;
  readonly evaluatedPrice: string | null;
  readonly supplierNameKey: string | null;
  readonly supplierWebsite: string | null;
  readonly supplierWebsiteSource: string | null;
}

/** Where an indexed passage sits in its source's canonical text. */
export interface PassageRecord {
  readonly chunkId: string;
  readonly documentId: string | null;
  readonly charStart: number;
  readonly charEnd: number;
  readonly text: string;
}

export interface BidderRecord {
  readonly noticeId: string;
  readonly role: BidderRole;
  readonly position: number;
  readonly name: string;
  readonly nameKey: string;
  readonly country: string | null;
  readonly price: string | null;
  readonly currency: string | null;
  readonly rejectionReason: string | null;
  readonly jvMembers: readonly string[];
}

/** The awards-feed filters, with the domain-dependent parts resolved by the caller. */
export interface AwardFeedFilters {
  /** The raw search text, matched against notice titles. */
  readonly q?: string | undefined;
  /** `companyNameKey(q)`: matched against every spelling of a bidder's firm ('' matches no bidder). */
  readonly nameKey?: string | undefined;
  readonly country?: string | undefined;
  readonly canonicalCountry?: string | undefined;
  /** Resolved focus group; null for an unknown group (matches nothing). */
  readonly countryGroupMembers?: readonly string[] | null | undefined;
  readonly category?: TenderCategory | undefined;
  readonly subcategory?: ConsultingSubcategory | undefined;
  readonly role?: BidderRole | undefined;
  /** One project's awards (`notices_project_id_idx`). */
  readonly projectId?: string | undefined;
}

const awardColumns = {
  noticeId: contractAwards.noticeId,
  source: notices.source,
  title: notices.title,
  projectId: notices.projectId,
  projectName: notices.projectName,
  country: notices.country,
  countries: notices.countries,
  category: notices.category,
  subcategory: notices.subcategory,
  contactWebUrl: notices.contactWebUrl,
  awardDate: contractAwards.awardDate,
  contractDuration: contractAwards.contractDuration,
  currency: contractAwards.currency,
  contractPrice: contractAwards.contractPrice,
  evaluatedPrice: contractAwards.evaluatedPrice,
  supplierNameKey: contractAwards.supplierNameKey,
  supplierWebsite: contractAwards.supplierWebsite,
  supplierWebsiteSource: contractAwards.supplierWebsiteSource,
};

/** `%`, `_` and the escape itself are literal in a search box, not wildcards. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/**
 * Award ids whose bidders match: a name-key substring (the key folds case,
 * accents and punctuation, so it holds no LIKE metacharacters) of any
 * spelling of the bidder's firm (`company_aliases`, docs/ARCHITECTURE.md), so
 * "aday group" finds the awards printed "ADAY GRUP İNŞAAT" too; optionally in
 * one role. The semi-join reads the narrow bidder table once; counts are
 * cached per filter hash, and a rebuild of the firms retires them.
 */
function bidderMatch(nameKey: string | undefined, role: BidderRole | undefined): SQL {
  const conditions: SQL[] = [];
  if (nameKey !== undefined) {
    conditions.push(nameKey === '' ? sql`false` : firmMatches(bidderFirm, likePattern(nameKey)));
  }
  if (role !== undefined) {
    conditions.push(eq(awardBidders.role, role));
  }
  return sql`${contractAwards.noticeId} in (select ${awardBidders.noticeId} from ${awardBidders} left join ${companyAliases} on ${bidderAlias} where ${and(...conditions)})`;
}

/**
 * The feed's WHERE. Only awards with a named winner are listed (the legacy
 * feed's rule): an anonymous individual or an unparsed body is not a record
 * of who won. Country filters mirror the tender list's semantics.
 */
export function awardFeedWhere(filters: AwardFeedFilters): SQL {
  const conditions: SQL[] = [isNotNull(contractAwards.supplierNameKey)];
  if (filters.country !== undefined) {
    const canonical = filters.canonicalCountry ?? filters.country;
    conditions.push(
      sql`(upper(${notices.country}) = ${filters.country.trim().toUpperCase()} or ${arrayOverlaps(notices.countries, [canonical])})`,
    );
  }
  if (filters.countryGroupMembers !== undefined) {
    const members = filters.countryGroupMembers;
    conditions.push(
      members === null || members.length === 0
        ? sql`false`
        : arrayOverlaps(notices.countries, [...members]),
    );
  }
  if (filters.category !== undefined) {
    conditions.push(eq(notices.category, filters.category));
  }
  if (filters.subcategory !== undefined) {
    conditions.push(eq(notices.subcategory, filters.subcategory));
  }
  if (filters.projectId !== undefined) {
    conditions.push(eq(notices.projectId, filters.projectId));
  }
  if (filters.q !== undefined && filters.role !== undefined) {
    // "Only awards where a bidder matching q held this role."
    conditions.push(bidderMatch(filters.nameKey ?? '', filters.role));
  } else if (filters.q !== undefined) {
    conditions.push(
      sql`(${bidderMatch(filters.nameKey ?? '', undefined)} or ${notices.title} ilike ${likePattern(filters.q)})`,
    );
  } else if (filters.role !== undefined) {
    conditions.push(
      sql`exists (select 1 from ${awardBidders} where ${awardBidders.noticeId} = ${contractAwards.noticeId} and ${awardBidders.role} = ${filters.role})`,
    );
  }
  return and(...conditions) ?? sql`true`;
}

@Injectable()
export class AwardsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  /** Newest award first (`contract_awards_award_date_idx`), undated last. */
  page(filters: AwardFeedFilters, page: LimitOffset): Promise<AwardRecord[]> {
    return this.database.db
      .select(awardColumns)
      .from(contractAwards)
      .innerJoin(notices, eq(notices.id, contractAwards.noticeId))
      .where(awardFeedWhere(filters))
      .orderBy(
        sql`${contractAwards.awardDate} desc nulls last`,
        sql`${contractAwards.noticeId} desc`,
      )
      .limit(page.limit)
      .offset(page.offset);
  }

  async count(filters: AwardFeedFilters): Promise<number> {
    const [row] = await this.database.db
      .select({ total: count() })
      .from(contractAwards)
      .innerJoin(notices, eq(notices.id, contractAwards.noticeId))
      .where(awardFeedWhere(filters));
    return row?.total ?? 0;
  }

  async byNoticeIds(noticeIds: readonly string[]): Promise<AwardRecord[]> {
    if (noticeIds.length === 0) {
      return [];
    }
    return this.database.db
      .select(awardColumns)
      .from(contractAwards)
      .innerJoin(notices, eq(notices.id, contractAwards.noticeId))
      .where(inArray(contractAwards.noticeId, [...noticeIds]));
  }

  /** Every bidder of the given awards in one query, in published order per role. */
  async biddersOf(noticeIds: readonly string[]): Promise<BidderRecord[]> {
    if (noticeIds.length === 0) {
      return [];
    }
    return this.database.db
      .select({
        noticeId: awardBidders.noticeId,
        role: awardBidders.role,
        position: awardBidders.position,
        name: awardBidders.name,
        nameKey: awardBidders.nameKey,
        country: awardBidders.country,
        price: awardBidders.price,
        currency: awardBidders.currency,
        rejectionReason: awardBidders.rejectionReason,
        jvMembers: awardBidders.jvMembers,
      })
      .from(awardBidders)
      .where(inArray(awardBidders.noticeId, [...noticeIds]))
      .orderBy(asc(awardBidders.noticeId), asc(awardBidders.role), asc(awardBidders.position));
  }

  /** Public passages by id; a private upload's chunk is never a similar-award citation. */
  passages(chunkIds: readonly string[]): Promise<PassageRecord[]> {
    if (chunkIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.database.db
      .select({
        chunkId: chunks.id,
        documentId: chunks.documentId,
        charStart: chunks.charStart,
        charEnd: chunks.charEnd,
        text: chunks.text,
      })
      .from(chunks)
      .where(and(inArray(chunks.id, [...chunkIds]), isNull(chunks.ownerOrganizationId)));
  }
}
