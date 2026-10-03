import { Injectable } from '@nestjs/common';
import type { AiCallStatus, AiFeature } from '@pintell/contracts';
import { type DatabaseHandle, type ExtractionSpend, publicExtractionSpend } from '@pintell/db';
import { aiCalls } from '@pintell/db/schema';
import { and, desc, eq, gte, isNotNull, type SQL, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { countAll } from '../shared/sql.js';

/** Calls, outcomes, tokens and cost of one slice; input counts cached tokens too. */
export interface AiTotalsRow {
  readonly requests: number;
  readonly ok: number;
  readonly failed: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
  readonly averageMs: number | null;
}

export interface AiCallRowView {
  readonly id: string;
  readonly createdAt: Date;
  readonly feature: AiFeature;
  readonly model: string;
  readonly status: AiCallStatus;
  readonly failure: string | null;
  readonly detail: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costUsd: number;
  readonly durationMs: number;
}

const RECENT_CALLS = 50;
const FAILURE_REASONS = 20;

function sum(column: SQL | typeof aiCalls.outputTokens): SQL<number> {
  return sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);
}

function totals() {
  return {
    requests: countAll(),
    ok: countAll(eq(aiCalls.status, 'ok')),
    failed: countAll(eq(aiCalls.status, 'failed')),
    inputTokens: sum(
      sql`${aiCalls.inputTokens} + ${aiCalls.cacheReadTokens} + ${aiCalls.cacheWriteTokens}`,
    ),
    outputTokens: sum(aiCalls.outputTokens),
    costUsd: sql<number>`coalesce(sum(${aiCalls.costUsd}), 0)`.mapWith(Number),
    averageMs: sql<number | null>`avg(${aiCalls.durationMs})`.mapWith((value: string | null) =>
      value === null ? null : Math.round(Number(value)),
    ),
  };
}

/** The AI usage log (`ai_calls`) read for the console, over the calls since `since`. Read-only. */
@Injectable()
export class AiUsageRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async totals(since: Date): Promise<AiTotalsRow> {
    const [row] = await this.database.db
      .select(totals())
      .from(aiCalls)
      .where(gte(aiCalls.createdAt, since));
    return (
      row ?? {
        requests: 0,
        ok: 0,
        failed: 0,
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        averageMs: null,
      }
    );
  }

  byFeature(since: Date): Promise<(AiTotalsRow & { feature: AiFeature })[]> {
    return this.database.db
      .select({ feature: aiCalls.feature, ...totals() })
      .from(aiCalls)
      .where(gte(aiCalls.createdAt, since))
      .groupBy(aiCalls.feature)
      .orderBy(desc(sql`count(*)`));
  }

  byModel(since: Date): Promise<(AiTotalsRow & { model: string })[]> {
    return this.database.db
      .select({ model: aiCalls.model, ...totals() })
      .from(aiCalls)
      .where(gte(aiCalls.createdAt, since))
      .groupBy(aiCalls.model)
      .orderBy(desc(sql`count(*)`));
  }

  byDay(since: Date): Promise<(AiTotalsRow & { day: string })[]> {
    const day = sql<string>`to_char(${aiCalls.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
    return this.database.db
      .select({ day, ...totals() })
      .from(aiCalls)
      .where(gte(aiCalls.createdAt, since))
      .groupBy(day)
      .orderBy(desc(day));
  }

  failures(since: Date): Promise<{ reason: string | null; count: number }[]> {
    return this.database.db
      .select({ reason: aiCalls.failure, count: countAll() })
      .from(aiCalls)
      .where(and(gte(aiCalls.createdAt, since), isNotNull(aiCalls.failure)))
      .groupBy(aiCalls.failure)
      .orderBy(desc(sql`count(*)`))
      .limit(FAILURE_REASONS);
  }

  /** What public extraction has spent today and this month, as the worker's ceilings count it. */
  spend(now: Date): Promise<ExtractionSpend> {
    return publicExtractionSpend(this.database.db, now);
  }

  recent(since: Date): Promise<AiCallRowView[]> {
    return this.database.db
      .select({
        id: aiCalls.id,
        createdAt: aiCalls.createdAt,
        feature: aiCalls.feature,
        model: aiCalls.model,
        status: aiCalls.status,
        failure: aiCalls.failure,
        detail: aiCalls.detail,
        inputTokens: aiCalls.inputTokens,
        outputTokens: aiCalls.outputTokens,
        costUsd: sql<number>`${aiCalls.costUsd}`.mapWith(Number),
        durationMs: aiCalls.durationMs,
      })
      .from(aiCalls)
      .where(gte(aiCalls.createdAt, since))
      .orderBy(desc(aiCalls.createdAt))
      .limit(RECENT_CALLS);
  }
}
