import type { Plan } from '@pintell/contracts';
import { and, asc, eq, inArray, type SQL, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { tokenReservations, tokenUsage } from '../schema/accounts.js';

export {
  buildReclaimStaleUpdate,
  type ReclaimedReservation,
  reclaimStaleReservations,
  STALE_RESERVATION_AGE_MS,
} from './token-reclaim.js';

const PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The usage period an instant falls in: `YYYY-MM` of the UTC calendar month. */
export function usagePeriod(at: Date): string {
  if (Number.isNaN(at.getTime())) {
    throw new RangeError('usagePeriod needs a valid date');
  }
  return at.toISOString().slice(0, 7);
}

export interface QuotaPolicyLimits {
  defaultMonthlyTokens: number;
  planLimits: Partial<Record<Plan, number>>;
}

export interface OrganizationQuota {
  plan: Plan;
  tokenLimitOverride: number | null;
}

/** override ?? plan limit ?? policy default — the precedence documented on quota_policy. */
export function resolveTokenLimit(
  organization: OrganizationQuota,
  policy: QuotaPolicyLimits,
): number {
  return (
    organization.tokenLimitOverride ??
    policy.planLimits[organization.plan] ??
    policy.defaultMonthlyTokens
  );
}

interface UsageKey {
  organizationId: string;
  /** From `usagePeriod`; settle and release must pass the reservation's period. */
  period: string;
}

export interface ReserveTokensInput extends UsageKey {
  /** Worst case for the request (prompt estimate + max output tokens); at least one. */
  tokens: number;
  /** Monthly limit from `resolveTokenLimit`; null means the caller enforces none. */
  limit: number | null;
}

export interface SettleTokensInput extends UsageKey {
  /** Exactly what `reserveTokens` reserved for this request. */
  reserved: number;
  inputTokens: number;
  outputTokens: number;
}

export interface ReleaseTokensInput extends UsageKey {
  reserved: number;
}

export interface UsageSnapshot {
  usedTokens: number;
  reservedTokens: number;
}

export type ReserveResult = { granted: true; usage: UsageSnapshot } | { granted: false };

function assertTokenCount(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer, got ${value}`);
  }
}

function assertPeriod(period: string): void {
  if (!PERIOD_PATTERN.test(period)) {
    throw new RangeError(`period must be YYYY-MM, got ${period}`);
  }
}

function assertReserveInput(input: ReserveTokensInput): void {
  assertPeriod(input.period);
  assertTokenCount('tokens', input.tokens);
  if (input.tokens === 0) {
    throw new RangeError('tokens must be at least 1: an empty hold cannot be itemised');
  }
  if (input.limit !== null) {
    assertTokenCount('limit', input.limit);
  }
}

function usageRow(key: UsageKey) {
  return and(eq(tokenUsage.organizationId, key.organizationId), eq(tokenUsage.period, key.period));
}

/**
 * Takes freed tokens off the running total. The clamp only guards the
 * non-negative check against a total that drifted below its itemised holds
 * (a hold taken before holds were itemised, reset by the old sweep).
 */
function withoutReserved(released: SQL | number): SQL {
  return sql`greatest(${tokenUsage.reservedTokens} - ${released}, 0)`;
}

/** The conditional UPDATE behind `reserveTokens`; exported for tests. */
export function buildReserveUpdate(db: Executor, input: ReserveTokensInput) {
  assertReserveInput(input);
  const withinLimit =
    input.limit === null
      ? undefined
      : sql`${tokenUsage.usedTokens} + ${tokenUsage.reservedTokens} + ${input.tokens} <= ${input.limit}`;
  return db
    .update(tokenUsage)
    .set({ reservedTokens: sql`${tokenUsage.reservedTokens} + ${input.tokens}` })
    .where(and(usageRow(input), withinLimit))
    .returning({ usedTokens: tokenUsage.usedTokens, reservedTokens: tokenUsage.reservedTokens });
}

/** The row that itemises a granted reservation; exported for tests. */
export function buildReservationInsert(db: Executor, input: ReserveTokensInput) {
  assertReserveInput(input);
  return db
    .insert(tokenReservations)
    .values({ organizationId: input.organizationId, period: input.period, tokens: input.tokens });
}

/**
 * Removes one hold of this organization, period and size, returning what it
 * held (nothing when the sweep already reclaimed it); exported for tests.
 *
 * Holds of one size are interchangeable for the budget, so settle and release
 * need nothing beyond what their callers already pass. Taking the oldest keeps
 * every remaining row no older than the live hold it stands for, so the sweep
 * never reclaims a request that is still running. SKIP LOCKED lets two
 * requests of one size finish together instead of one waiting for, then
 * missing, the row the other took.
 */
export function buildReservationDelete(db: Executor, input: ReleaseTokensInput) {
  assertPeriod(input.period);
  assertTokenCount('reserved', input.reserved);
  const oldest = db
    .select({ id: tokenReservations.id })
    .from(tokenReservations)
    .where(
      and(
        eq(tokenReservations.organizationId, input.organizationId),
        eq(tokenReservations.period, input.period),
        eq(tokenReservations.tokens, input.reserved),
      ),
    )
    .orderBy(asc(tokenReservations.createdAt))
    .limit(1)
    .for('update', { skipLocked: true });
  return db
    .delete(tokenReservations)
    .where(inArray(tokenReservations.id, oldest))
    .returning({ tokens: tokenReservations.tokens });
}

function releasedHold(db: Executor, input: ReleaseTokensInput) {
  return db.$with('released').as(buildReservationDelete(db, input));
}

/** What the hold deleted in the same statement freed; zero when there was none. */
function releasedBy(released: ReturnType<typeof releasedHold>): SQL {
  return sql`coalesce((select sum(${released.tokens}) from ${released}), 0)`;
}

/**
 * The statement behind `settleTokens`; exported for tests. Deleting the hold
 * and taking it off the total happen in one statement, so a hold is freed
 * exactly once: after the sweep reclaimed it, a late settle frees nothing.
 */
export function buildSettleUpdate(db: Executor, input: SettleTokensInput) {
  assertTokenCount('inputTokens', input.inputTokens);
  assertTokenCount('outputTokens', input.outputTokens);
  const released = releasedHold(db, input);
  const spent = input.inputTokens + input.outputTokens;
  return db
    .with(released)
    .update(tokenUsage)
    .set({
      reservedTokens: withoutReserved(releasedBy(released)),
      usedTokens: sql`${tokenUsage.usedTokens} + ${spent}`,
      inputTokens: sql`${tokenUsage.inputTokens} + ${input.inputTokens}`,
      outputTokens: sql`${tokenUsage.outputTokens} + ${input.outputTokens}`,
      requests: sql`${tokenUsage.requests} + 1`,
    })
    .where(usageRow(input));
}

/** The statement behind `releaseTokens`; exported for tests. */
export function buildReleaseUpdate(db: Executor, input: ReleaseTokensInput) {
  const released = releasedHold(db, input);
  return db
    .with(released)
    .update(tokenUsage)
    .set({ reservedTokens: withoutReserved(releasedBy(released)) })
    .where(usageRow(input));
}

/**
 * Reserves `tokens` against the organization's monthly limit, or refuses.
 *
 * The check and the increment are one conditional UPDATE on one row, so two
 * concurrent requests cannot both pass a check that only one of them fits
 * (the legacy counter read, compared, then wrote). The row is created first
 * with ON CONFLICT DO NOTHING so the UPDATE always has something to lock; the
 * hold is itemised in `token_reservations` in the same transaction.
 *
 * Every granted reservation must end in `settleTokens` or `releaseTokens`; one
 * orphaned by a crashed process is reclaimed by `reclaimStaleReservations`.
 */
export async function reserveTokens(
  db: Executor,
  input: ReserveTokensInput,
): Promise<ReserveResult> {
  assertReserveInput(input);
  await db
    .insert(tokenUsage)
    .values({ organizationId: input.organizationId, period: input.period })
    .onConflictDoNothing();
  return db.transaction(async (tx): Promise<ReserveResult> => {
    const [usage] = await buildReserveUpdate(tx, input);
    if (usage === undefined) {
      return { granted: false };
    }
    await buildReservationInsert(tx, input);
    return { granted: true, usage };
  });
}

/**
 * Replaces a reservation with what the answer actually cost and counts the
 * request. Real spend is recorded even when it exceeds the reservation, and
 * even when the sweep already reclaimed the hold: the provider has billed it.
 */
export async function settleTokens(db: Executor, input: SettleTokensInput): Promise<void> {
  await buildSettleUpdate(db, input);
}

/** Returns a reservation unused (the request failed before reaching the model). */
export async function releaseTokens(db: Executor, input: ReleaseTokensInput): Promise<void> {
  await buildReleaseUpdate(db, input);
}
