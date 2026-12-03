import { and, eq, gte, inArray, isNull, lt, type SQL, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { excluded } from '../helpers/upsert.js';
import { aiCalls } from '../schema/ai-calls.js';
import { extractionRuns } from '../schema/compliance-runs.js';
import { publicSpendHolds } from '../schema/spend-holds.js';
import {
  type ExtractionSpend,
  PUBLIC_CALL_FEATURES,
  type PublicSpendFeature,
  startOfSpendDay,
  startOfSpendMonth,
  usd,
} from './extraction-spend.js';

/**
 * How long a hold counts without growing: far beyond one model call (the
 * 10-minute timeout ceiling with its retry), the longest a live holder goes
 * between two growths. Older holds belong to a process that died.
 */
export const STALE_SPEND_HOLD_AGE_MS = 2 * 60 * 60 * 1000;

/** The ceilings a hold must fit under, in US dollars. */
export interface SpendCeilings {
  readonly dailyUsd: number;
  readonly monthlyUsd: number;
}

export interface SpendHoldInput {
  /** The holder's own id: the first call takes the hold, every later one grows it. */
  readonly holdId: string;
  readonly feature: PublicSpendFeature;
  /** What the next call may bill at most. */
  readonly amountUsd: number;
  readonly ceilings: SpendCeilings;
  readonly now: Date;
}

export type SpendHoldResult =
  { readonly granted: true } | { readonly granted: false; readonly cap: 'daily' | 'monthly' };

// Every holder takes this lock first, so two holds are never weighed against
// the same total. Settling needs no lock: it books the cost and drops the
// hold in one transaction, which a reader sees whole or not at all.
const LOCK_KEY = 'public_spend_holds';

/** Settled public spend since `since`, as a scalar subquery (`publicExtractionSpend`'s scope). */
function settledSince(db: Executor, since: Date): SQL {
  const runs = db
    .select({ total: sql`coalesce(sum(${extractionRuns.costUsd}), 0)` })
    .from(extractionRuns)
    .where(and(isNull(extractionRuns.ownerOrganizationId), gte(extractionRuns.createdAt, since)));
  const calls = db
    .select({ total: sql`coalesce(sum(${aiCalls.costUsd}), 0)` })
    .from(aiCalls)
    .where(and(inArray(aiCalls.feature, [...PUBLIC_CALL_FEATURES]), gte(aiCalls.createdAt, since)));
  return sql`(${runs}) + (${calls})`;
}

/**
 * Settled public spend of the spend day and month (Tashkent's) plus every live hold, read
 * in one statement so a run that settles meanwhile is counted exactly once.
 * A live hold counts against today whenever it was taken: it is spend still
 * to come.
 */
export async function publicSpendInFlight(db: Executor, now: Date): Promise<ExtractionSpend> {
  const held = sql`coalesce(sum(${publicSpendHolds.amountUsd}), 0)`;
  const [row] = await db
    .select({
      today: sql<string>`(${settledSince(db, startOfSpendDay(now))} + ${held})::text`,
      month: sql<string>`(${settledSince(db, startOfSpendMonth(now))} + ${held})::text`,
    })
    .from(publicSpendHolds)
    .where(gte(publicSpendHolds.heldAt, new Date(now.getTime() - STALE_SPEND_HOLD_AGE_MS)));
  return { todayUsd: usd(row?.today), monthUsd: usd(row?.month) };
}

/** The ceiling `amountUsd` more would pass; null when it fits under both. */
export function ceilingPassed(
  spend: ExtractionSpend,
  amountUsd: number,
  ceilings: SpendCeilings,
): 'daily' | 'monthly' | null {
  if (spend.monthUsd + amountUsd > ceilings.monthlyUsd) {
    return 'monthly';
  }
  return spend.todayUsd + amountUsd > ceilings.dailyUsd ? 'daily' : null;
}

/** A positive amount as `numeric(12,6)` takes it, never rounded down to nothing. */
function heldAmount(amountUsd: number): string {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new RangeError(`a hold must be a positive amount, got ${amountUsd}`);
  }
  return (Math.ceil(amountUsd * 1_000_000) / 1_000_000).toFixed(6);
}

/**
 * Takes or grows a hold on public AI spend, or refuses when the settled
 * spend, the live holds and this amount together would pass a ceiling. The
 * check and the write happen under one transaction-scoped advisory lock, so
 * concurrent extraction slots and replicas are weighed one after another.
 */
export function holdPublicSpend(db: Executor, input: SpendHoldInput): Promise<SpendHoldResult> {
  const amount = heldAmount(input.amountUsd);
  return db.transaction(async (tx): Promise<SpendHoldResult> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${LOCK_KEY}, 0))`);
    const cap = ceilingPassed(
      await publicSpendInFlight(tx, input.now),
      input.amountUsd,
      input.ceilings,
    );
    if (cap !== null) {
      return { granted: false, cap };
    }
    await tx
      .insert(publicSpendHolds)
      .values({ id: input.holdId, feature: input.feature, amountUsd: amount, heldAt: input.now })
      .onConflictDoUpdate({
        target: publicSpendHolds.id,
        set: {
          amountUsd: sql`${publicSpendHolds.amountUsd} + ${excluded(publicSpendHolds.amountUsd)}`,
          heldAt: input.now,
        },
      });
    return { granted: true };
  });
}

/** Drops a hold: its spend is booked (pass `tx` of that write) or never happened. */
export async function releasePublicSpendHold(db: Executor, holdId: string): Promise<void> {
  await db.delete(publicSpendHolds).where(eq(publicSpendHolds.id, holdId));
}

export interface ReclaimedSpendHolds {
  readonly holds: number;
  readonly amountUsd: number;
}

/** Deletes holds not grown since `heldSince`: they stopped counting at that age already. */
export async function reclaimStaleSpendHolds(
  db: Executor,
  heldSince: Date,
): Promise<ReclaimedSpendHolds> {
  if (Number.isNaN(heldSince.getTime())) {
    throw new RangeError('reclaimStaleSpendHolds needs a valid date');
  }
  const rows = await db
    .delete(publicSpendHolds)
    .where(lt(publicSpendHolds.heldAt, heldSince))
    .returning({ amountUsd: publicSpendHolds.amountUsd });
  return {
    holds: rows.length,
    amountUsd: rows.reduce((sum, row) => sum + usd(row.amountUsd), 0),
  };
}
