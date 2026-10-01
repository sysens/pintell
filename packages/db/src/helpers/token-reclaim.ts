import { and, eq, lt, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { tokenReservations, tokenUsage } from '../schema/accounts.js';

/**
 * How old a hold must be before it is treated as orphaned: far beyond the
 * longest legitimate holder (a chat answer with its one retry at the 10-minute
 * model timeout ceiling, or an upload extraction).
 */
export const STALE_RESERVATION_AGE_MS = 2 * 60 * 60 * 1000;

export interface ReclaimedReservation {
  organizationId: string;
  period: string;
  /** Tokens the reclaimed holds of this organization and period held together. */
  reclaimed: number;
  /** How many holds that was. */
  reservations: number;
}

/**
 * The statement behind `reclaimStaleReservations`; exported for tests. The
 * holds are deleted and their exact sum taken off each total in one
 * statement, so a crash cannot leave one done without the other.
 */
export function buildReclaimStaleUpdate(db: Executor, heldSince: Date) {
  if (Number.isNaN(heldSince.getTime())) {
    throw new RangeError('reclaimStaleReservations needs a valid date');
  }
  const stale = db.$with('stale').as(
    db.delete(tokenReservations).where(lt(tokenReservations.createdAt, heldSince)).returning({
      organizationId: tokenReservations.organizationId,
      period: tokenReservations.period,
      tokens: tokenReservations.tokens,
    }),
  );
  const totals = db.$with('totals').as(
    db
      .select({
        organizationId: stale.organizationId,
        period: stale.period,
        freed: sql<number>`sum(${stale.tokens})`.as('freed'),
        holds: sql<number>`count(*)`.as('holds'),
      })
      .from(stale)
      .groupBy(stale.organizationId, stale.period),
  );
  return (
    db
      .with(stale, totals)
      .update(tokenUsage)
      // Clamped like settle and release: a total that drifted below its
      // itemised holds must not break the non-negative check.
      .set({ reservedTokens: sql`greatest(${tokenUsage.reservedTokens} - ${totals.freed}, 0)` })
      .from(totals)
      .where(
        and(
          eq(tokenUsage.organizationId, totals.organizationId),
          eq(tokenUsage.period, totals.period),
        ),
      )
      .returning({
        organizationId: tokenUsage.organizationId,
        period: tokenUsage.period,
        // sum() and count() arrive as strings (numeric, bigint).
        reclaimed: sql<number>`${totals.freed}`.mapWith(Number),
        reservations: sql<number>`${totals.holds}`.mapWith(Number),
      })
  );
}

/**
 * Frees holds orphaned by a process that died between reserve and
 * settle/release — without this they stay counted until the period ends.
 * Only holds taken before `heldSince` are freed, each by exactly what it
 * held, so neither a live request nor the organization's other activity is
 * affected. A reclaimed hold that is settled after all still records its
 * spend and frees nothing twice.
 */
export function reclaimStaleReservations(
  db: Executor,
  heldSince: Date,
): Promise<ReclaimedReservation[]> {
  return buildReclaimStaleUpdate(db, heldSince);
}
