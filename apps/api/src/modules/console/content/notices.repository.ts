import { Injectable } from '@nestjs/common';
import type { ConsoleNoticeListQuery, TenderStage } from '@pintell/contracts';
import {
  AWARD_NOTICE_TYPE,
  type DatabaseHandle,
  estimateRowCount,
  type Executor,
  noticeSearchQuery,
} from '@pintell/db';
import { isOpportunityNotice, noticeListOrder, notices } from '@pintell/db/schema';
import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  gte,
  isNotNull,
  lt,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { type PageTotal, toLimitOffset } from '../../../common/http/pagination.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll, containsPattern } from '../shared/sql.js';
import {
  noticeColumns,
  noticeDetailColumns,
  type NoticeDetailRow,
  type NoticeRow,
} from './notice-rows.js';

/**
 * The stage filter with the same rules as domain `tenderStage`, written with
 * column operators so the instant is encoded by the column (a raw Date
 * parameter is not serialised by the driver under Drizzle).
 */
export function noticeStageCondition(stage: TenderStage, now: Date): SQL {
  const opportunity = isOpportunityNotice();
  switch (stage) {
    case 'open':
      return sql`(${opportunity} and ${gte(notices.deadlineAt, now)})`;
    case 'closed':
      return sql`(${opportunity} and ${lt(notices.deadlineAt, now)})`;
    case 'awarded':
      return eq(notices.noticeType, AWARD_NOTICE_TYPE);
    case 'information':
      return sql`(${notices.noticeType} is null or (${notices.noticeType} <> ${AWARD_NOTICE_TYPE} and not ${opportunity}) or (${opportunity} and ${notices.deadlineAt} is null))`;
  }
}

export function noticeListConditions(query: ConsoleNoticeListQuery, now: Date): SQL[] {
  const conditions: SQL[] = [];
  if (query.q !== undefined) {
    conditions.push(
      sql`(${notices.searchVector} @@ ${noticeSearchQuery(query.q)} or ${notices.id} = ${query.q} or ${notices.bidReference} ilike ${containsPattern(query.q)})`,
    );
  }
  if (query.source !== undefined) {
    conditions.push(eq(notices.source, query.source));
  }
  if (query.provenance !== undefined) {
    conditions.push(eq(notices.provenance, query.provenance));
  }
  if (query.country !== undefined) {
    const byPrimary = sql`upper(${notices.country}) = upper(${query.country})`;
    conditions.push(or(byPrimary, arrayContains(notices.countries, [query.country])) ?? byPrimary);
  }
  if (query.stage !== undefined) {
    conditions.push(noticeStageCondition(query.stage, now));
  }
  if (query.category !== undefined) {
    conditions.push(eq(notices.category, query.category));
  }
  if (query.projectId !== undefined) {
    conditions.push(eq(notices.projectId, query.projectId));
  }
  if (query.noticeType !== undefined) {
    conditions.push(eq(notices.noticeType, query.noticeType));
  }
  if (query.procurementMethod !== undefined) {
    conditions.push(eq(notices.procurementMethodCode, query.procurementMethod));
  }
  return conditions;
}

/** At most this many values per option list; upstream has a few dozen of each. */
const MAX_OPTIONS = 200;

export interface OptionRow {
  readonly value: string;
  readonly label: string | null;
  readonly count: number;
}

/** Mirrored notices for operators (L-48), newest first in `noticeListOrder`. */
@Injectable()
export class NoticesRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  async list(
    query: ConsoleNoticeListQuery,
    now: Date,
  ): Promise<{ rows: NoticeRow[]; total: PageTotal }> {
    const conditions = noticeListConditions(query, now);
    const where = and(...conditions);
    const { limit, offset } = toLimitOffset(query);
    const [rows, total] = await Promise.all([
      this.database.db
        .select(noticeColumns)
        .from(notices)
        .where(where)
        .orderBy(...noticeListOrder())
        .limit(limit)
        .offset(offset),
      this.total(conditions.length === 0, where),
    ]);
    return { rows, total };
  }

  /** The unfiltered archive is counted by the planner; a filtered list exactly. */
  private async total(unfiltered: boolean, where: SQL | undefined): Promise<PageTotal> {
    if (unfiltered) {
      const estimate = await estimateRowCount(this.database.db, notices);
      if (estimate !== null) {
        return { total: estimate, isEstimate: true };
      }
    }
    const [row] = await this.database.db.select({ count: countAll() }).from(notices).where(where);
    return { total: row?.count ?? 0, isEstimate: false };
  }

  /** The notice types and procurement methods stored, most used first. */
  async options(): Promise<{ noticeTypes: OptionRow[]; procurementMethods: OptionRow[] }> {
    const count = countAll();
    const [noticeTypes, procurementMethods] = await Promise.all([
      this.database.db
        .select({
          value: sql<string>`${notices.noticeType}`,
          label: sql<string | null>`null`,
          count,
        })
        .from(notices)
        .where(isNotNull(notices.noticeType))
        .groupBy(notices.noticeType)
        .orderBy(desc(count), asc(notices.noticeType))
        .limit(MAX_OPTIONS),
      this.database.db
        .select({
          value: sql<string>`${notices.procurementMethodCode}`,
          label: sql<string | null>`max(${notices.procurementMethodName})`,
          count,
        })
        .from(notices)
        .where(isNotNull(notices.procurementMethodCode))
        .groupBy(notices.procurementMethodCode)
        .orderBy(desc(count), asc(notices.procurementMethodCode))
        .limit(MAX_OPTIONS),
    ]);
    return { noticeTypes, procurementMethods };
  }

  async find(id: string): Promise<NoticeRow | null> {
    const [row] = await this.database.db
      .select(noticeColumns)
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1);
    return row ?? null;
  }

  async detail(id: string): Promise<NoticeDetailRow | null> {
    const [row] = await this.database.db
      .select(noticeDetailColumns)
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1);
    return row ?? null;
  }

  /** The two bodies, locked for the re-sanitise that follows in the same transaction. */
  async bodiesForUpdate(
    id: string,
    executor: Executor,
  ): Promise<{ bodyHtml: string | null; bodyRaw: string | null } | null> {
    const [row] = await executor
      .select({ bodyHtml: notices.bodyHtml, bodyRaw: notices.bodyRaw })
      .from(notices)
      .where(eq(notices.id, id))
      .limit(1)
      .for('update');
    return row ?? null;
  }

  async saveSanitized(id: string, bodyHtml: string | null, executor: Executor): Promise<void> {
    await executor.update(notices).set({ bodyHtml }).where(eq(notices.id, id));
  }
}
