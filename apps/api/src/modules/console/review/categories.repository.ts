import { Injectable } from '@nestjs/common';
import type {
  CategoryExportQuery,
  CategorySource,
  ConsultingAudience,
  ConsultingSubcategory,
  NoticeSource,
  TenderCategory,
} from '@pintell/contracts';
import { AWARD_NOTICE_TYPE, type DatabaseHandle, type Executor } from '@pintell/db';
import { contractAwards, noticeListOrder, notices } from '@pintell/db/schema';
import { and, asc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { adbProjectUrlColumn } from '../../catalog/source-urls.js';
import { countAll } from '../shared/sql.js';

export interface CategoryRow {
  readonly noticeId: string;
  readonly title: string | null;
  readonly country: string | null;
  readonly countries: string[];
  readonly noticeType: string | null;
  readonly procurementGroup: string | null;
  readonly procurementMethodName: string | null;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly audience: ConsultingAudience | null;
  readonly categorySource: CategorySource | null;
  readonly confidence: number | null;
  readonly rationale: string | null;
}

export interface AwardReviewRow {
  readonly noticeId: string;
  readonly source: NoticeSource;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly title: string | null;
  readonly projectName: string | null;
  readonly country: string | null;
  readonly procurementGroup: string | null;
  readonly procurementMethodCode: string | null;
  readonly supplierName: string | null;
  readonly supplierCountry: string | null;
  readonly contractPrice: string | null;
  readonly currency: string | null;
  readonly awardDate: string | null;
  readonly categorySource: CategorySource | null;
  readonly adbProjectUrl: string | null;
}

export interface StoredCategory {
  readonly id: string;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly categorySource: CategorySource | null;
}

function exportConditions(query: CategoryExportQuery): SQL[] {
  const conditions: SQL[] = [];
  if (query.category !== undefined) {
    conditions.push(inArray(notices.category, query.category));
  }
  if (query.source !== undefined) {
    conditions.push(inArray(notices.categorySource, query.source));
  }
  if (query.maxConfidence !== undefined) {
    conditions.push(lte(notices.categoryConfidence, query.maxConfidence));
  }
  if (query.publishedFrom !== undefined) {
    conditions.push(gte(notices.noticeDate, query.publishedFrom));
  }
  if (query.publishedTo !== undefined) {
    conditions.push(lte(notices.noticeDate, query.publishedTo));
  }
  return conditions;
}

/** The operator category review round-trip (L-13, legacy D41). */
@Injectable()
export class CategoriesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async exportRows(query: CategoryExportQuery): Promise<{ rows: CategoryRow[]; total: number }> {
    const where = and(...exportConditions(query));
    const [rows, totals] = await Promise.all([
      this.database.db
        .select({
          noticeId: notices.id,
          title: notices.title,
          country: notices.country,
          countries: notices.countries,
          noticeType: notices.noticeType,
          procurementGroup: notices.procurementGroup,
          procurementMethodName: notices.procurementMethodName,
          category: notices.category,
          subcategory: notices.subcategory,
          audience: notices.consultingAudience,
          categorySource: notices.categorySource,
          confidence: notices.categoryConfidence,
          rationale: notices.categoryRationale,
        })
        .from(notices)
        .where(where)
        .orderBy(...noticeListOrder())
        .limit(query.limit),
      this.database.db.select({ count: countAll() }).from(notices).where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  /** One batch of award notices for the CSV export, in id order (stable across batches). */
  async awardBatch(
    query: CategoryExportQuery,
    offset: number,
    limit: number,
  ): Promise<AwardReviewRow[]> {
    return this.database.db
      .select({
        noticeId: notices.id,
        source: notices.source,
        category: notices.category,
        subcategory: notices.subcategory,
        title: notices.title,
        projectName: notices.projectName,
        country: notices.country,
        procurementGroup: notices.procurementGroup,
        procurementMethodCode: notices.procurementMethodCode,
        supplierName: contractAwards.supplierName,
        supplierCountry: contractAwards.supplierCountry,
        contractPrice: contractAwards.contractPrice,
        currency: contractAwards.currency,
        awardDate: contractAwards.awardDate,
        categorySource: notices.categorySource,
        adbProjectUrl: adbProjectUrlColumn(),
      })
      .from(notices)
      .leftJoin(contractAwards, eq(contractAwards.noticeId, notices.id))
      .where(and(eq(notices.noticeType, AWARD_NOTICE_TYPE), ...exportConditions(query)))
      .orderBy(asc(notices.id))
      .limit(limit)
      .offset(offset);
  }

  /** The stored labels of the notices to correct, locked until the import commits. */
  async storedCategories(ids: readonly string[], executor: Executor): Promise<StoredCategory[]> {
    if (ids.length === 0) {
      return [];
    }
    return executor
      .select({
        id: notices.id,
        category: notices.category,
        subcategory: notices.subcategory,
        categorySource: notices.categorySource,
      })
      .from(notices)
      .where(inArray(notices.id, [...ids]))
      .for('update');
  }

  /**
   * A person's correction: `manual`, no confidence (nobody computed one), no
   * rules rationale. Outside Consulting the sub-direction and audience are
   * cleared, as the table's checks require.
   */
  async applyCorrection(
    id: string,
    correction: { category: TenderCategory; subcategory: ConsultingSubcategory | null },
    now: Date,
    executor: Executor,
  ): Promise<void> {
    await executor
      .update(notices)
      .set({
        category: correction.category,
        subcategory: correction.category === 'consulting' ? correction.subcategory : null,
        subcategoryConfidence: null,
        categorySource: 'manual',
        categoryConfidence: null,
        categoryRationale: null,
        categoryUpdatedAt: now,
        ...(correction.category === 'consulting' ? {} : { consultingAudience: null }),
      })
      .where(eq(notices.id, id));
  }
}
