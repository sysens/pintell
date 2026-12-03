import type { AiFeature } from '@pintell/contracts';
import { and, gte, inArray, isNull, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { aiCalls } from '../schema/ai-calls.js';
import { extractionRuns } from '../schema/compliance-runs.js';

/**
 * Public model calls that write no extraction run, so their cost is read from
 * `ai_calls`: the similarity judge, and the transcription of public scans with
 * the second reading of their quotes. An organization's transcription is
 * `transcription` and is never counted here: its token quota governs it.
 */
export const PUBLIC_CALL_FEATURES = [
  'similarity',
  'public_transcription',
] as const satisfies readonly AiFeature[];

/** What a hold on public spend is taken for: a run's calls, or calls booked in `ai_calls`. */
export type PublicSpendFeature = 'extraction' | (typeof PUBLIC_CALL_FEATURES)[number];

/** What public AI work (extraction, the similarity check, public scans) has cost this spend day and month. */
export interface ExtractionSpend {
  readonly todayUsd: number;
  readonly monthUsd: number;
}

/**
 * The spend ceilings' day and month are Tashkent's (UTC+5, no daylight saving
 * since 1992), where the owner works: on a UTC day the day's cap ran out at
 * 02:20 of the owner's new day (2026-12-04) and came back only at 05:00.
 */
export const SPEND_DAY_OFFSET_MINUTES = 5 * 60;

const OFFSET_MS = SPEND_DAY_OFFSET_MINUTES * 60_000;

/** The instant the spend month of `now` began (the 1st, 00:00 Tashkent). */
export function startOfSpendMonth(now: Date): Date {
  const local = new Date(now.getTime() + OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - OFFSET_MS);
}

/** The instant the spend day of `now` began (00:00 Tashkent). */
export function startOfSpendDay(now: Date): Date {
  const local = new Date(now.getTime() + OFFSET_MS);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - OFFSET_MS,
  );
}

export function usd(value: string | null | undefined): number {
  const amount = Number(value ?? '0');
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

/**
 * The spend the extraction ceilings are checked against: every public run,
 * summaries included — they are the same paid calls — plus the calls that
 * stop at the same ceiling but write no run (`PUBLIC_CALL_FEATURES`), read
 * from `ai_calls`. Never an organization's upload, which its own token
 * quota governs. The console reports the ceiling from it; the worker checks
 * the ceiling against the same spend plus what jobs in flight still hold
 * (`publicSpendInFlight`), since a running pass books its cost only at its end.
 */
export async function publicExtractionSpend(db: Executor, now: Date): Promise<ExtractionSpend> {
  const day = startOfSpendDay(now).toISOString();
  const month = startOfSpendMonth(now);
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
      .where(
        and(inArray(aiCalls.feature, [...PUBLIC_CALL_FEATURES]), gte(aiCalls.createdAt, month)),
      ),
  ]);
  return {
    todayUsd: usd(runs[0]?.today) + usd(judge[0]?.today),
    monthUsd: usd(runs[0]?.month) + usd(judge[0]?.month),
  };
}
