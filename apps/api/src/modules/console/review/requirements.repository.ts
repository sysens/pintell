import { Injectable } from '@nestjs/common';
import type { ConsoleRequirementListQuery, ReviewDecision } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { notices, requirements } from '@pintell/db/schema';
import { and, asc, desc, eq, inArray, or, type SQL, sql } from 'drizzle-orm';

import { toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll, matchesText } from '../shared/sql.js';
import {
  requirementColumns,
  requirementReviewer,
  type RequirementRow,
} from './requirement-rows.js';

export interface ReviewWrite {
  readonly decision: ReviewDecision;
  readonly note: string | null;
  readonly reviewerId: string;
  readonly at: Date;
}

export interface RequirementNoticeRow {
  readonly noticeId: string;
  readonly title: string;
  readonly requirements: number;
}

export function listConditions(query: ConsoleRequirementListQuery): SQL[] {
  const conditions: SQL[] = [];
  if (query.grounding !== undefined) {
    conditions.push(inArray(requirements.grounding, query.grounding));
  }
  if (query.layer !== undefined) {
    conditions.push(inArray(requirements.layer, query.layer));
  }
  if (query.key !== undefined) {
    conditions.push(eq(requirements.key, query.key));
  }
  if (query.importance !== undefined) {
    conditions.push(inArray(requirements.importance, query.importance));
  }
  if (query.reviewStatus !== undefined) {
    conditions.push(inArray(requirements.reviewStatus, query.reviewStatus));
  }
  if (query.noticeId !== undefined) {
    conditions.push(eq(requirements.noticeId, query.noticeId));
  }
  if (query.documentId !== undefined) {
    conditions.push(eq(requirements.sourceDocumentId, query.documentId));
  }
  if (query.isMandatory !== undefined) {
    conditions.push(eq(requirements.isMandatory, query.isMandatory));
  }
  if (query.appliesTo !== undefined) {
    conditions.push(inArray(requirements.appliesTo, query.appliesTo));
  }
  if (query.q !== undefined) {
    conditions.push(
      matchesText(query.q, [requirements.evidenceQuote, requirements.label, notices.title]),
    );
  }
  return conditions;
}

/** Extracted requirements as operators audit them (L-47, L-31 review queue). */
@Injectable()
export class RequirementsRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  /**
   * The review queue (`reviewStatus=pending` alone) reads oldest first, as
   * it is worked through; every other view reads newest first.
   */
  async list(
    query: ConsoleRequirementListQuery,
  ): Promise<{ rows: RequirementRow[]; total: number }> {
    const where = and(...listConditions(query));
    const queue = query.reviewStatus?.length === 1 && query.reviewStatus[0] === 'pending';
    const order = queue
      ? [asc(requirements.createdAt), asc(requirements.id)]
      : [desc(requirements.createdAt), desc(requirements.id)];
    const { limit, offset } = toLimitOffset(query);
    const [rows, totals] = await Promise.all([
      this.database.db
        .select(requirementColumns)
        .from(requirements)
        .innerJoin(notices, eq(notices.id, requirements.noticeId))
        .leftJoin(requirementReviewer, eq(requirementReviewer.id, requirements.reviewedByUserId))
        .where(where)
        .orderBy(...order)
        .limit(limit)
        .offset(offset),
      this.database.db
        .select({ count: countAll() })
        .from(requirements)
        .innerJoin(notices, eq(notices.id, requirements.noticeId))
        .where(where),
    ]);
    return { rows, total: totals[0]?.count ?? 0 };
  }

  /**
   * Tenders that have requirements (legacy `requirements/notices/`), built
   * from the requirement rows so the picker never offers an empty result;
   * the most recently read first.
   */
  async notices(q: string | undefined, limit: number): Promise<RequirementNoticeRow[]> {
    return this.database.db
      .select({
        noticeId: requirements.noticeId,
        title: sql<string>`coalesce(max(${notices.title}), '')`,
        requirements: countAll(),
      })
      .from(requirements)
      .innerJoin(notices, eq(notices.id, requirements.noticeId))
      .where(
        q === undefined
          ? undefined
          : or(eq(requirements.noticeId, q), matchesText(q, [notices.title])),
      )
      .groupBy(requirements.noticeId)
      .orderBy(sql`max(${requirements.createdAt}) desc`, asc(requirements.noticeId))
      .limit(limit);
  }

  async find(id: string, executor: Executor = this.database.db): Promise<RequirementRow | null> {
    const [row] = await executor
      .select(requirementColumns)
      .from(requirements)
      .innerJoin(notices, eq(notices.id, requirements.noticeId))
      .leftJoin(requirementReviewer, eq(requirementReviewer.id, requirements.reviewedByUserId))
      .where(eq(requirements.id, id))
      .limit(1);
    return row ?? null;
  }

  async review(id: string, review: ReviewWrite, executor: Executor): Promise<void> {
    await executor
      .update(requirements)
      .set({
        reviewStatus: review.decision,
        reviewNote: review.note,
        reviewedByUserId: review.reviewerId,
        reviewedAt: review.at,
      })
      .where(eq(requirements.id, id));
  }
}
