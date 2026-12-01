import { randomUUID } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase, rolledBack } from '../__fixtures__/it-database.js';
import type { DatabaseHandle, Executor } from '../client.js';
import { aiCalls } from '../schema/ai-calls.js';
import { extractionRuns } from '../schema/compliance-runs.js';
import { publicSpendHolds } from '../schema/spend-holds.js';
import { notices } from '../schema/tenders.js';
import { publicExtractionSpend } from './extraction-spend.js';
import {
  holdPublicSpend,
  publicSpendInFlight,
  reclaimStaleSpendHolds,
  releasePublicSpendHold,
  STALE_SPEND_HOLD_AGE_MS,
} from './spend-holds.js';

// Months of their own, far from anything another suite writes.
const MARCH = new Date('2031-03-15T10:00:00.000Z');
const APRIL = new Date('2031-04-15T10:00:00.000Z');
const NOTICE = 'IT-SPEND-1';
const CEILINGS = { dailyUsd: 5, monthlyUsd: 50 };

function hold(db: Executor, amountUsd: number, now = MARCH, holdId: string = randomUUID()) {
  return holdPublicSpend(db, { holdId, feature: 'extraction', amountUsd, ceilings: CEILINGS, now });
}

describe.skipIf(IT_DATABASE_URL === undefined)('public spend holds against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    handle = openItDatabase(12);
    await handle.db
      .insert(notices)
      .values({
        id: NOTICE,
        source: 'worldbank',
        lastSyncedAt: MARCH,
        noticeType: 'Invitation for Bids',
        title: 'x',
      })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await handle.close();
  });

  it('weighs settled runs, the judge and live holds together, and grows one hold', () =>
    rolledBack(handle.db, async (tx) => {
      await tx.insert(extractionRuns).values({
        noticeId: NOTICE,
        layers: ['L2'],
        status: 'ok',
        costUsd: '2.000000',
        createdAt: MARCH,
      });
      await tx.insert(aiCalls).values({
        feature: 'similarity',
        model: 'claude-opus-5',
        status: 'ok',
        costUsd: '0.500000',
        durationMs: 10,
        createdAt: MARCH,
      });
      const holdId = randomUUID();
      expect(await hold(tx, 1.5, MARCH, holdId)).toEqual({ granted: true });
      expect(await hold(tx, 0.75, MARCH, holdId)).toEqual({ granted: true });
      expect(await publicSpendInFlight(tx, MARCH)).toEqual({ todayUsd: 4.75, monthUsd: 4.75 });
      // 4.75 settled and held: another half dollar would pass the day's five.
      expect(await hold(tx, 0.5)).toEqual({ granted: false, cap: 'daily' });
      const rows = await tx.select().from(publicSpendHolds).where(eq(publicSpendHolds.id, holdId));
      expect(rows.map((row) => row.amountUsd)).toEqual(['2.250000']);

      // Booking the cost and dropping the hold together leaves the total where it was.
      await tx.transaction(async (settle) => {
        await settle.insert(extractionRuns).values({
          noticeId: NOTICE,
          layers: ['L3'],
          status: 'ok',
          costUsd: '1.100000',
          createdAt: MARCH,
        });
        await releasePublicSpendHold(settle, holdId);
      });
      expect(await publicSpendInFlight(tx, MARCH)).toEqual({ todayUsd: 3.6, monthUsd: 3.6 });
      // Another month starts from nothing settled.
      expect(await publicSpendInFlight(tx, APRIL)).toEqual({ todayUsd: 0, monthUsd: 0 });
    }));

  it("counts a public scan's transcription, never an organization's", () =>
    rolledBack(handle.db, async (tx) => {
      const call = { model: 'claude-sonnet-5-5', status: 'ok' as const, durationMs: 10 };
      await tx.insert(aiCalls).values([
        { ...call, feature: 'public_transcription', costUsd: '0.300000', createdAt: MARCH },
        { ...call, feature: 'transcription', costUsd: '0.700000', createdAt: MARCH },
        // Read by its run, never twice from the log.
        { ...call, feature: 'extraction', costUsd: '0.900000', createdAt: MARCH },
      ]);
      expect(await publicSpendInFlight(tx, MARCH)).toEqual({ todayUsd: 0.3, monthUsd: 0.3 });
      expect(await publicExtractionSpend(tx, MARCH)).toEqual({ todayUsd: 0.3, monthUsd: 0.3 });
      const held = await holdPublicSpend(tx, {
        holdId: randomUUID(),
        feature: 'public_transcription',
        amountUsd: 4.7,
        ceilings: CEILINGS,
        now: MARCH,
      });
      expect(held).toEqual({ granted: true });
      expect(await hold(tx, 0.01)).toEqual({ granted: false, cap: 'daily' });
    }));

  it('stops counting a hold nobody grew and lets the sweep delete it', () =>
    rolledBack(handle.db, async (tx) => {
      const stale = new Date(MARCH.getTime() - STALE_SPEND_HOLD_AGE_MS - 60_000);
      expect(await hold(tx, 4, stale)).toEqual({ granted: true });
      expect(await hold(tx, 1, MARCH)).toEqual({ granted: true });
      expect(await publicSpendInFlight(tx, MARCH)).toEqual({ todayUsd: 1, monthUsd: 1 });
      const reclaimed = await reclaimStaleSpendHolds(
        tx,
        new Date(MARCH.getTime() - STALE_SPEND_HOLD_AGE_MS),
      );
      expect(reclaimed).toEqual({ holds: 1, amountUsd: 4 });
      expect(await tx.select().from(publicSpendHolds)).toHaveLength(1);
    }));

  it('never holds past a ceiling, however many jobs race for it', async () => {
    const ids = Array.from({ length: 40 }, () => randomUUID());
    try {
      const attempts = await Promise.all(ids.map((id) => hold(handle.db, 0.5, APRIL, id)));
      expect(attempts.filter((attempt) => attempt.granted)).toHaveLength(10);
      expect(await publicSpendInFlight(handle.db, APRIL)).toEqual({ todayUsd: 5, monthUsd: 5 });
    } finally {
      await handle.db.delete(publicSpendHolds).where(inArray(publicSpendHolds.id, ids));
    }
  });
});
