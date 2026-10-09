import {
  type Database,
  type ReclaimedReservation,
  type ReclaimedSpendHolds,
  reclaimStaleReservations,
  reclaimStaleSpendHolds,
  STALE_RESERVATION_AGE_MS,
  STALE_SPEND_HOLD_AGE_MS,
} from '@pintell/db';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';

export abstract class ReservationStore {
  /** Frees every hold taken before `heldSince`; reports what each organization and period got back. */
  abstract reclaimStale(heldSince: Date): Promise<readonly ReclaimedReservation[]>;
  /** Deletes public spend holds not grown since `heldSince` (`public_spend_holds`). */
  abstract reclaimStaleSpend(heldSince: Date): Promise<ReclaimedSpendHolds>;
}

@Injectable()
export class DrizzleReservationStore extends ReservationStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  reclaimStale(heldSince: Date): Promise<readonly ReclaimedReservation[]> {
    return reclaimStaleReservations(this.db, heldSince);
  }

  reclaimStaleSpend(heldSince: Date): Promise<ReclaimedSpendHolds> {
    return reclaimStaleSpendHolds(this.db, heldSince);
  }
}

/**
 * Frees token reservations orphaned by a process that died between reserve
 * and settle/release (an API replica killed mid-answer, a worker lost
 * mid-extraction). Without it they stay counted against the organization
 * until the month ends. Each hold is itemised, so only holds older than
 * `STALE_RESERVATION_AGE_MS` are freed, by exactly what they held — an
 * organization busy with other requests is reclaimed like an idle one. Each
 * reclaim is logged, because an orphan means a process did not finish.
 *
 * The public spend holds of the extraction ceilings are swept here too: they
 * stop counting at their stale age by themselves, so this only keeps the
 * table small and says that a worker died mid-pass.
 */
@Injectable()
export class ReclaimTokenReservationsHandler {
  constructor(
    private readonly store: ReservationStore,
    private readonly clock: Clock,
  ) {}

  async handle(
    _payload: JobPayload<'reclaim-token-reservations'>,
    context: JobContext,
  ): Promise<JobResult> {
    const heldSince = new Date(this.clock.now().getTime() - STALE_RESERVATION_AGE_MS);
    const reclaimed = await this.store.reclaimStale(heldSince);
    for (const row of reclaimed) {
      context.log.warn(
        {
          organizationId: row.organizationId,
          period: row.period,
          tokens: row.reclaimed,
          reservations: row.reservations,
        },
        'orphaned token reservations reclaimed',
      );
    }
    const spendHeldSince = new Date(this.clock.now().getTime() - STALE_SPEND_HOLD_AGE_MS);
    const spend = await this.store.reclaimStaleSpend(spendHeldSince);
    if (spend.holds > 0) {
      context.log.warn(
        { holds: spend.holds, amountUsd: spend.amountUsd },
        'orphaned public spend holds reclaimed',
      );
    }
    return {
      rows: reclaimed.length,
      reservations: reclaimed.reduce((sum, row) => sum + row.reservations, 0),
      tokens: reclaimed.reduce((sum, row) => sum + row.reclaimed, 0),
      heldSince: heldSince.toISOString(),
      spendHolds: spend.holds,
      spendHeldUsd: spend.amountUsd,
    };
  }
}
