import { and, gte, isNull, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { extractionRuns } from '../schema/compliance-runs.js';

/** What public (non-upload) extraction has cost so far this UTC day and this UTC month. */
export interface ExtractionSpend {
  readonly todayUsd: number;
  readonly monthUsd: number;
}

function startOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function startOfUtcDate(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * The spend the extraction ceilings are checked against: every public run,
 * summaries included — they are the same paid calls — and never an
 * organization's upload, which its own token quota governs. Read by the worker
 * before it pays for a layer and by the console that reports the ceiling, so
 * both measure the same thing.
 */
export async function publicExtractionSpend(db: Executor, now: Date): Promise<ExtractionSpend> {
  const day = startOfUtcDate(now);
  const [row] = await db
    .select({
      today: sql<
        string | null
      >`sum(${extractionRuns.costUsd}) filter (where ${extractionRuns.createdAt} >= ${day.toISOString()}::timestamptz)::text`,
      month: sql<string | null>`sum(${extractionRuns.costUsd})::text`,
    })
    .from(extractionRuns)
    .where(
      and(
        isNull(extractionRuns.ownerOrganizationId),
        gte(extractionRuns.createdAt, startOfUtcMonth(now)),
      ),
    );
  const usd = (value: string | null | undefined): number => {
    const amount = Number(value ?? '0');
    return Number.isFinite(amount) && amount > 0 ? amount : 0;
  };
  return { todayUsd: usd(row?.today), monthUsd: usd(row?.month) };
}
