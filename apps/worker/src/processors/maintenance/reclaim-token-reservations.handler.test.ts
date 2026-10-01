import { type ReclaimedReservation, STALE_RESERVATION_AGE_MS } from '@pintell/db';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext } from '../../testing/fakes.js';
import {
  ReclaimTokenReservationsHandler,
  ReservationStore,
} from './reclaim-token-reservations.handler.js';

class ScriptedStore extends ReservationStore {
  readonly cutoffs: Date[] = [];

  constructor(private readonly rows: readonly ReclaimedReservation[]) {
    super();
  }

  reclaimStale(heldSince: Date): Promise<readonly ReclaimedReservation[]> {
    this.cutoffs.push(heldSince);
    return Promise.resolve(this.rows);
  }
}

const NOW = new Date('2026-09-24T12:00:00.000Z');

describe('ReclaimTokenReservationsHandler', () => {
  it('frees only holds older than the safe age and reports what they held', async () => {
    const store = new ScriptedStore([
      { organizationId: 'org_1', period: '2026-09', reclaimed: 9_000, reservations: 2 },
      { organizationId: 'org_2', period: '2026-08', reclaimed: 4_500, reservations: 1 },
    ]);
    const handler = new ReclaimTokenReservationsHandler(store, new FixedClock(NOW));
    const result = await handler.handle(
      {},
      testContext({ queue: 'maintenance', name: 'reclaim-token-reservations' }),
    );
    expect(store.cutoffs).toEqual([new Date(NOW.getTime() - STALE_RESERVATION_AGE_MS)]);
    expect(result).toEqual({
      rows: 2,
      reservations: 3,
      tokens: 13_500,
      heldSince: '2026-09-24T10:00:00.000Z',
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
