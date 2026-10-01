import { Injectable } from '@nestjs/common';
import type {
  ConsoleSummaryListQuery,
  Grounding,
  ReviewDecision,
  ReviewStatus,
} from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import {
  evaluationCriteria,
  noticeSummaries,
  notices,
  requiredDocuments,
  users,
} from '@pintell/db/schema';
import { and, asc, desc, eq, inArray, isNull, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll, matchesText } from '../shared/sql.js';

/** Most rows of one kind a single pass writes; a detail screen is not a paged list. */
const MAX_ITEMS = 200;

export interface SummaryRow {
  readonly noticeId: string;
  readonly noticeTitle: string | null;
  readonly noticeCountry: string | null;
  readonly noticeDeadlineDate: string | null;
  readonly scopeSummary: string;
  readonly scopeSummaryUz: string | null;
  readonly scopeSummaryRu: string | null;
  readonly extractionConfidence: number | null;
  readonly reviewStatus: ReviewStatus;
  readonly reviewedAt: Date | null;
  readonly reviewNote: string | null;
  readonly reviewerId: string | null;
  readonly reviewerName: string | null;
  readonly runId: string | null;
  readonly criteria: number;
  readonly documents: number;
  readonly updatedAt: Date;
}

export interface ReadingItemRow {
  readonly id: string;
  readonly text: string;
  readonly weightPercent: number | null;
  readonly evidenceQuote: string;
  readonly grounding: Grounding;
  readonly sourceDocumentId: string | null;
}

export interface SummaryReview {
  readonly decision: ReviewDecision;
  readonly note: string | null;
  readonly reviewerId: string;
  readonly at: Date;
  /** Set when the operator corrected the text; the summary then counts as rewritten. */
  readonly text: { readonly en: string; readonly uz: string; readonly ru: string } | null;
}

const reviewer = alias(users, 'summary_reviewer');

type ReadingTable = typeof evaluationCriteria | typeof requiredDocuments;

/** Rows of the same public pass as the summary (every public row when the run is gone). */
function samePass(table: ReadingTable): SQL {
  return sql`${table.noticeId} = ${noticeSummaries.noticeId} and ${table.ownerOrganizationId} is null and (${noticeSummaries.runId} is null or ${table.runId} = ${noticeSummaries.runId})`;
}

const summaryColumns = {
  noticeId: noticeSummaries.noticeId,
  noticeTitle: notices.title,
  noticeCountry: notices.country,
  noticeDeadlineDate: notices.deadlineDate,
  scopeSummary: noticeSummaries.scopeSummary,
  scopeSummaryUz: noticeSummaries.scopeSummaryUz,
  scopeSummaryRu: noticeSummaries.scopeSummaryRu,
  extractionConfidence: noticeSummaries.extractionConfidence,
  reviewStatus: noticeSummaries.reviewStatus,
  reviewedAt: noticeSummaries.reviewedAt,
  reviewNote: noticeSummaries.reviewNote,
  reviewerId: reviewer.id,
  reviewerName: reviewer.fullName,
  runId: noticeSummaries.runId,
  criteria:
    sql<number>`(select count(*) from ${evaluationCriteria} where ${samePass(evaluationCriteria)})`.mapWith(
      Number,
    ),
  documents:
    sql<number>`(select count(*) from ${requiredDocuments} where ${samePass(requiredDocuments)})`.mapWith(
      Number,
    ),
  updatedAt: noticeSummaries.updatedAt,
};

export function summaryListConditions(query: ConsoleSummaryListQuery): SQL[] {
  const conditions: SQL[] = [];
  if (query.reviewStatus !== undefined) {
    conditions.push(inArray(noticeSummaries.reviewStatus, query.reviewStatus));
  }
  if (query.q !== undefined) {
    const text = matchesText(query.q, [notices.title]);
    conditions.push(or(eq(noticeSummaries.noticeId, query.q), text) ?? text);
  }
  return conditions;
}

/** Notice scope summaries and the rows read beside them, as operators review them (L-31). */
@Injectable()
export class SummariesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  /** The queue (`pending` alone) reads oldest first, as it is worked through; the rest newest first. */
  async list(query: ConsoleSummaryListQuery): Promise<{ rows: SummaryRow[]; total: number }> {
    const where = and(...summaryListConditions(query));
    const queue = query.reviewStatus?.length === 1 && query.reviewStatus[0] === 'pending';
    const order = queue
      ? [asc(noticeSummaries.updatedAt), asc(noticeSummaries.noticeId)]
      : [desc(noticeSummaries.updatedAt), asc(noticeSummaries.noticeId)];
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select(summaryColumns)
        .from(noticeSummaries)
        .innerJoin(notices, eq(notices.id, noticeSummaries.noticeId))
        .leftJoin(reviewer, eq(reviewer.id, noticeSummaries.reviewedByUserId))
        .where(where)
        .orderBy(...order)
        .limit(limit)
        .offset(offset),
      this.database.db
        .select({ count: countAll() })
        .from(noticeSummaries)
        .innerJoin(notices, eq(notices.id, noticeSummaries.noticeId))
        .where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  async find(noticeId: string, executor: Executor = this.database.db): Promise<SummaryRow | null> {
    const [row] = await executor
      .select(summaryColumns)
      .from(noticeSummaries)
      .innerJoin(notices, eq(notices.id, noticeSummaries.noticeId))
      .leftJoin(reviewer, eq(reviewer.id, noticeSummaries.reviewedByUserId))
      .where(eq(noticeSummaries.noticeId, noticeId))
      .limit(1);
    return row ?? null;
  }

  /** Evaluation criteria of the summary's pass, in the document's order. */
  criteria(noticeId: string, runId: string | null): Promise<ReadingItemRow[]> {
    const t = evaluationCriteria;
    return this.database.db
      .select({
        id: t.id,
        text: t.criterion,
        weightPercent: t.weightPercent,
        evidenceQuote: t.evidenceQuote,
        grounding: t.grounding,
        sourceDocumentId: t.sourceDocumentId,
      })
      .from(t)
      .where(and(eq(t.noticeId, noticeId), isNull(t.ownerOrganizationId), ofRun(t, runId)))
      .orderBy(asc(t.ordinal), asc(t.id))
      .limit(MAX_ITEMS);
  }

  /** Required documents of the summary's pass, in the document's order. */
  documents(noticeId: string, runId: string | null): Promise<ReadingItemRow[]> {
    const t = requiredDocuments;
    return this.database.db
      .select({
        id: t.id,
        text: t.name,
        weightPercent: sql<number | null>`null::real`,
        evidenceQuote: t.evidenceQuote,
        grounding: t.grounding,
        sourceDocumentId: t.sourceDocumentId,
      })
      .from(t)
      .where(and(eq(t.noticeId, noticeId), isNull(t.ownerOrganizationId), ofRun(t, runId)))
      .orderBy(asc(t.ordinal), asc(t.id))
      .limit(MAX_ITEMS);
  }

  /**
   * Records the decision. A plain decision keeps `updated_at` (the reading's
   * own date, shown to vendors as when it was generated); a corrected text is
   * a new version of it and moves the date.
   */
  async review(noticeId: string, review: SummaryReview, executor: Executor): Promise<void> {
    await executor
      .update(noticeSummaries)
      .set({
        reviewStatus: review.decision,
        reviewNote: review.note,
        reviewedByUserId: review.reviewerId,
        reviewedAt: review.at,
        ...(review.text === null
          ? { updatedAt: sql`${noticeSummaries.updatedAt}` }
          : {
              scopeSummary: review.text.en,
              scopeSummaryUz: review.text.uz,
              scopeSummaryRu: review.text.ru,
            }),
      })
      .where(eq(noticeSummaries.noticeId, noticeId));
  }

  async correctCriterion(
    id: string,
    criterion: string,
    weightPercent: number | null,
    executor: Executor,
  ): Promise<void> {
    await executor
      .update(evaluationCriteria)
      .set({ criterion, weightPercent })
      .where(eq(evaluationCriteria.id, id));
  }

  async correctDocument(id: string, name: string, executor: Executor): Promise<void> {
    await executor.update(requiredDocuments).set({ name }).where(eq(requiredDocuments.id, id));
  }
}

function ofRun(table: ReadingTable, runId: string | null): SQL | undefined {
  return runId === null ? undefined : eq(table.runId, runId);
}
