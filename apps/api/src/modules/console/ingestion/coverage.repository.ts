import { Injectable } from '@nestjs/common';
import type {
  CategorySource,
  DocumentKind,
  DocumentStatus,
  TenderCategory,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { documents, isHarvestQueued, notices } from '@pintell/db/schema';
import { and, desc, eq, inArray, isNotNull, lte, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll } from '../shared/sql.js';

const MIRRORED = eq(documents.origin, 'mirrored');
/** Outcomes that produced no readable text. */
const FAILED_STATUSES: DocumentStatus[] = ['access_denied', 'unreachable', 'no_text', 'rejected'];

export interface HarvestTotals {
  readonly total: number;
  readonly pending: number;
  readonly fetched: number;
  readonly accessDenied: number;
  readonly unreachable: number;
  readonly noText: number;
  readonly rejected: number;
  readonly scanned: number;
  readonly dueNow: number;
  readonly averageChars: number | null;
}

export interface HarvestFailureRow {
  readonly id: string;
  readonly url: string | null;
  readonly kind: DocumentKind;
  readonly status: DocumentStatus;
  readonly httpStatus: number | null;
  readonly attempts: number;
  readonly lastError: string | null;
  readonly lastAttemptAt: Date | null;
  readonly nextAttemptAt: Date | null;
}

export interface ClassificationTotals {
  readonly notices: number;
  readonly classified: number;
  readonly unread: number;
  readonly lowConfidence: number;
}

export interface Bucket<Value extends string> {
  readonly value: Value;
  readonly count: number;
}

/** What the harvest and the classifier have reached (legacy `--status` reports). Read-only. */
@Injectable()
export class CoverageRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async harvestTotals(now: Date): Promise<HarvestTotals> {
    const status = (value: DocumentStatus): SQL => sql`${documents.status} = ${value}`;
    const [row] = await this.database.db
      .select({
        total: countAll(),
        pending: countAll(status('pending')),
        fetched: countAll(status('fetched')),
        accessDenied: countAll(status('access_denied')),
        unreachable: countAll(status('unreachable')),
        noText: countAll(status('no_text')),
        rejected: countAll(status('rejected')),
        scanned: countAll(sql`${documents.hasTextLayer} = false`),
        dueNow: countAll(
          sql`${isHarvestQueued()} and (${documents.nextAttemptAt} is null or ${lte(documents.nextAttemptAt, now)})`,
        ),
        averageChars: sql<
          number | null
        >`avg(${documents.textChars}) filter (where ${status('fetched')})`.mapWith(
          (value: string | null) => (value === null ? null : Number(value)),
        ),
      })
      .from(documents)
      .where(MIRRORED);
    return (
      row ?? {
        total: 0,
        pending: 0,
        fetched: 0,
        accessDenied: 0,
        unreachable: 0,
        noText: 0,
        rejected: 0,
        scanned: 0,
        dueNow: 0,
        averageChars: null,
      }
    );
  }

  async harvestByKind(): Promise<Bucket<DocumentKind>[]> {
    return this.database.db
      .select({ value: documents.kind, count: countAll() })
      .from(documents)
      .where(MIRRORED)
      .groupBy(documents.kind)
      .orderBy(desc(sql`2`), documents.kind);
  }

  async recentHarvestFailures(limit: number): Promise<HarvestFailureRow[]> {
    return this.database.db
      .select({
        id: documents.id,
        url: documents.url,
        kind: documents.kind,
        status: documents.status,
        httpStatus: documents.httpStatus,
        attempts: documents.attempts,
        lastError: documents.lastError,
        lastAttemptAt: documents.lastAttemptAt,
        nextAttemptAt: documents.nextAttemptAt,
      })
      .from(documents)
      .where(
        and(
          MIRRORED,
          inArray(documents.status, FAILED_STATUSES),
          isNotNull(documents.lastAttemptAt),
        ),
      )
      .orderBy(desc(documents.lastAttemptAt))
      .limit(limit);
  }

  /** Coverage of the notices `condition` selects; `undefined` is the whole mirror. */
  async classificationTotals(
    condition: SQL | undefined,
    threshold: number,
  ): Promise<ClassificationTotals> {
    const [row] = await this.database.db
      .select({
        notices: countAll(),
        classified: countAll(sql`${notices.category} <> 'unknown'`),
        unread: countAll(sql`${notices.categoryUpdatedAt} is null`),
        lowConfidence: countAll(
          sql`${notices.categorySource} = 'rules' and ${notices.categoryConfidence} < ${threshold}`,
        ),
      })
      .from(notices)
      .where(condition);
    return row ?? { notices: 0, classified: 0, unread: 0, lowConfidence: 0 };
  }

  async byCategory(condition: SQL | undefined): Promise<Bucket<TenderCategory>[]> {
    return this.database.db
      .select({ value: notices.category, count: countAll() })
      .from(notices)
      .where(condition)
      .groupBy(notices.category)
      .orderBy(desc(sql`2`), notices.category);
  }

  async bySource(condition: SQL | undefined): Promise<Bucket<CategorySource>[]> {
    const rows = await this.database.db
      .select({ value: notices.categorySource, count: countAll() })
      .from(notices)
      .where(and(condition, isNotNull(notices.categorySource)))
      .groupBy(notices.categorySource)
      .orderBy(desc(sql`2`), notices.categorySource);
    return rows.flatMap((row) =>
      row.value === null ? [] : [{ value: row.value, count: row.count }],
    );
  }
}
