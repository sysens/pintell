import { Injectable } from '@nestjs/common';
import type { ConsultingSubcategory, NoticeSource, TenderCategory } from '@pintell/contracts';
import { type DatabaseHandle, estimateRowCount, type LimitOffset } from '@pintell/db';
import { notices, projects } from '@pintell/db/schema';
import { count, eq, type SQL } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { noticeListColumns, type NoticeListRow } from './notice-list.js';

/** What the member tools need to know about the tender they hang off. */
export interface NoticeRef {
  readonly id: string;
  readonly source: NoticeSource;
  readonly noticeType: string | null;
  readonly title: string | null;
  readonly projectId: string | null;
  readonly projectName: string | null;
  readonly category: TenderCategory;
  readonly subcategory: ConsultingSubcategory | null;
  readonly country: string | null;
  readonly countries: readonly string[];
  readonly noticeDate: string | null;
}

/**
 * Shared reads over `notices`: list pages (tenders, a project's notices, a
 * team lead's notices) and the existence check every `/tenders/:id/*` member
 * route starts with. Only list columns are selected — never the body.
 */
@Injectable()
export class NoticeCatalogRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  listRows(
    where: SQL | undefined,
    order: readonly SQL[],
    page: LimitOffset,
  ): Promise<NoticeListRow[]> {
    return this.database.db
      .select(noticeListColumns)
      .from(notices)
      .leftJoin(projects, eq(projects.id, notices.projectId))
      .where(where)
      .orderBy(...order)
      .limit(page.limit)
      .offset(page.offset);
  }

  /** COUNT(*) under the filters; callers cache it per filter hash. */
  async count(where: SQL | undefined): Promise<number> {
    const [row] = await this.database.db.select({ total: count() }).from(notices).where(where);
    return row?.total ?? 0;
  }

  /** The planner's row estimate for the whole table; null before the first ANALYZE. */
  estimateTotal(): Promise<number | null> {
    return estimateRowCount(this.database.db, notices);
  }

  async findRef(noticeId: string): Promise<NoticeRef | null> {
    const [row] = await this.database.db
      .select({
        id: notices.id,
        source: notices.source,
        noticeType: notices.noticeType,
        title: notices.title,
        projectId: notices.projectId,
        projectName: notices.projectName,
        category: notices.category,
        subcategory: notices.subcategory,
        country: notices.country,
        countries: notices.countries,
        noticeDate: notices.noticeDate,
      })
      .from(notices)
      .where(eq(notices.id, noticeId))
      .limit(1);
    return row ?? null;
  }
}
