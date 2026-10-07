import { and, eq, gte, isNull, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { aiCalls } from '../schema/ai-calls.js';
import { extractionRuns } from '../schema/compliance-runs.js';

/** What public AI work (extraction and the similarity check) has cost this UTC day and month. */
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

function usd(value: string | null | undefined): number {
  const amount = Number(value ?? '0');
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

/**
 * The spend the extraction ceilings are checked against: every public run,
 * summaries included — they are the same paid calls — plus the similarity
 * judge's calls, which stop at the same ceiling but write no run, so they are
 * read from `ai_calls`. Never an organization's upload, which its own token
 * quota governs. Read by the worker before it pays for a layer or a judgement
 * and by the console that reports the ceiling, so both measure the same thing.
 */
export async function publicExtractionSpend(db: Executor, now: Date): Promise<ExtractionSpend> {
  const day = startOfUtcDate(now).toISOString();
  const month = startOfUtcMonth(now);
  const [runs, judge] = await Promise.all([
    db
      .select({
        today: sql<
          string | null
        >`sum(${extractionRuns.costUsd}) filter (where ${extractionRuns.createdAt} >= ${day}::timestamptz)::text`,
        month: sql<string | null>`sum(${extractionRuns.costUsd})::text`,
      })
      .from(extractionRuns)
      .where(and(isNull(extractionRuns.ownerOrganizationId), gte(extractionRuns.createdAt, month))),
    db
      .select({
        today: sql<
          string | null
        >`sum(${aiCalls.costUsd}) filter (where ${aiCalls.createdAt} >= ${day}::timestamptz)::text`,
        month: sql<string | null>`sum(${aiCalls.costUsd})::text`,
      })
      .from(aiCalls)
      .where(and(eq(aiCalls.feature, 'similarity'), gte(aiCalls.createdAt, month))),
  ]);
  return {
    todayUsd: usd(runs[0]?.today) + usd(judge[0]?.today),
    monthUsd: usd(runs[0]?.month) + usd(judge[0]?.month),
  };
}
