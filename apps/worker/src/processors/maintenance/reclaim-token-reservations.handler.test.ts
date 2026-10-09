import {
  type ReclaimedReservation,
  type ReclaimedSpendHolds,
  STALE_RESERVATION_AGE_MS,
  STALE_SPEND_HOLD_AGE_MS,
} from '@pintell/db';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext } from '../../testing/fakes.js';
import {
  ReclaimTokenReservationsHandler,
  ReservationStore,
} from './reclaim-token-reservations.handler.js';

class ScriptedStore extends ReservationStore {
  readonly cutoffs: Date[] = [];
  readonly spendCutoffs: Date[] = [];

  constructor(
    private readonly rows: readonly ReclaimedReservation[],
    private readonly spend: ReclaimedSpendHolds = { holds: 0, amountUsd: 0 },
  ) {
    super();
  }

  reclaimStale(heldSince: Date): Promise<readonly ReclaimedReservation[]> {
    this.cutoffs.push(heldSince);
    return Promise.resolve(this.rows);
  }

  reclaimStaleSpend(heldSince: Date): Promise<ReclaimedSpendHolds> {
    this.spendCutoffs.push(heldSince);
    return Promise.resolve(this.spend);
  }
}

const NOW = new Date('2026-09-24T12:00:00.000Z');

describe('ReclaimTokenReservationsHandler', () => {
  it('frees only holds older than the safe age and reports what they held', async () => {
    const store = new ScriptedStore(
      [
        { organizationId: 'org_1', period: '2026-09', reclaimed: 9_000, reservations: 2 },
        { organizationId: 'org_2', period: '2026-08', reclaimed: 4_500, reservations: 1 },
      ],
      { holds: 1, amountUsd: 0.45 },
    );
    const handler = new ReclaimTokenReservationsHandler(store, new FixedClock(NOW));
    const result = await handler.handle(
      {},
      testContext({ queue: 'maintenance', name: 'reclaim-token-reservations' }),
    );
    expect(store.cutoffs).toEqual([new Date(NOW.getTime() - STALE_RESERVATION_AGE_MS)]);
    expect(store.spendCutoffs).toEqual([new Date(NOW.getTime() - STALE_SPEND_HOLD_AGE_MS)]);
    expect(result).toEqual({
      rows: 2,
      reservations: 3,
      tokens: 13_500,
      heldSince: '2026-09-24T10:00:00.000Z',
      spendHolds: 1,
      spendHeldUsd: 0.45,
    });
  });

  it('reports an idle sweep as nothing reclaimed', async () => {
    const handler = new ReclaimTokenReservationsHandler(new ScriptedStore([]), new FixedClock(NOW));
    expect(await handler.handle({}, testContext())).toMatchObject({
      rows: 0,
      reservations: 0,
      tokens: 0,
    });
  });
});
