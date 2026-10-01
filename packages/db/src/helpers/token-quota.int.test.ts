import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase, rolledBack } from '../__fixtures__/it-database.js';
import type { DatabaseHandle, Executor } from '../client.js';
import { organizations, tokenReservations, tokenUsage } from '../schema/accounts.js';
import {
  reclaimStaleReservations,
  releaseTokens,
  reserveTokens,
  settleTokens,
  STALE_RESERVATION_AGE_MS,
} from './token-quota.js';

const PERIOD = '2026-09';
const ORGS = ['org_it_quota', 'org_it_quiet', 'org_it_live', 'org_it_race'] as const;
const [ORG, QUIET, LIVE, RACE] = ORGS;

async function usage(db: Executor, organizationId: string) {
  const [row] = await db
    .select()
    .from(tokenUsage)
    .where(eq(tokenUsage.organizationId, organizationId));
  return row;
}

async function holds(db: Executor, organizationId: string): Promise<number> {
  const rows = await db
    .select({ id: tokenReservations.id })
    .from(tokenReservations)
    .where(eq(tokenReservations.organizationId, organizationId));
  return rows.length;
}

describe.skipIf(IT_DATABASE_URL === undefined)('token quota against PostgreSQL', () => {
  let handle: DatabaseHandle;

  beforeAll(async () => {
    handle = openItDatabase(12);
    await handle.db
      .insert(organizations)
      .values(ORGS.map((id) => ({ id, name: id })))
      .onConflictDoNothing();
  });

  afterAll(async () => {
    await handle.close();
  });

  it('reserves within the limit, refuses beyond it, and settles the exact hold', () =>
    rolledBack(handle.db, async (tx) => {
      const key = { organizationId: ORG, period: PERIOD };
      expect(await reserveTokens(tx, { ...key, tokens: 600, limit: 1000 })).toEqual({
        granted: true,
        usage: { usedTokens: 0, reservedTokens: 600 },
      });
      expect(await reserveTokens(tx, { ...key, tokens: 500, limit: 1000 })).toEqual({
        granted: false,
      });
      expect(await holds(tx, ORG)).toBe(1);
      await settleTokens(tx, { ...key, reserved: 600, inputTokens: 350, outputTokens: 120 });
      expect(await usage(tx, ORG)).toMatchObject({
        usedTokens: 470,
        reservedTokens: 0,
        inputTokens: 350,
        outputTokens: 120,
        requests: 1,
      });
      expect(await holds(tx, ORG)).toBe(0);
    }));

  it('frees a released hold exactly once and grants anything without a limit', () =>
    rolledBack(handle.db, async (tx) => {
      const key = { organizationId: ORG, period: PERIOD };
      await reserveTokens(tx, { ...key, tokens: 700, limit: null });
      await reserveTokens(tx, { ...key, tokens: 300, limit: null });
      await releaseTokens(tx, { ...key, reserved: 300 });
      await releaseTokens(tx, { ...key, reserved: 300 });
      expect(await usage(tx, ORG)).toMatchObject({ reservedTokens: 700, requests: 0 });
      expect(await holds(tx, ORG)).toBe(1);
    }));

  it('reclaims only holds older than the cut-off, comparing a bound timestamp', () =>
    rolledBack(handle.db, async (tx) => {
      await reserveTokens(tx, { organizationId: QUIET, period: PERIOD, tokens: 300, limit: null });
      await reserveTokens(tx, { organizationId: LIVE, period: PERIOD, tokens: 200, limit: null });
      await tx.execute(
        sql`update token_reservations set created_at = now() - interval '3 hours' where organization_id = ${QUIET}`,
      );
      const reclaimed = await reclaimStaleReservations(
        tx,
        new Date(Date.now() - STALE_RESERVATION_AGE_MS),
      );
      expect(reclaimed).toHaveLength(1);
      expect(reclaimed[0]).toMatchObject({ organizationId: QUIET, period: PERIOD, reclaimed: 300 });
      expect(await usage(tx, QUIET)).toMatchObject({ reservedTokens: 0 });
      expect(await usage(tx, LIVE)).toMatchObject({ reservedTokens: 200 });

      // A late settle still records what the provider billed and frees nothing twice.
      await settleTokens(tx, {
        organizationId: QUIET,
        period: PERIOD,
        reserved: 300,
        inputTokens: 250,
        outputTokens: 50,
      });
      expect(await usage(tx, QUIET)).toMatchObject({ reservedTokens: 0, usedTokens: 300 });
    }));

  it('never grants past the limit, however many requests race', async () => {
    const key = { organizationId: RACE, period: PERIOD };
    const attempts = await Promise.all(
      Array.from({ length: 40 }, () =>
        reserveTokens(handle.db, { ...key, tokens: 100, limit: 1000 }),
      ),
    );
    expect(attempts.filter((attempt) => attempt.granted)).toHaveLength(10);
    expect(await usage(handle.db, RACE)).toMatchObject({ reservedTokens: 1000, usedTokens: 0 });
    expect(await holds(handle.db, RACE)).toBe(10);

    await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        index % 2 === 0
          ? settleTokens(handle.db, { ...key, reserved: 100, inputTokens: 60, outputTokens: 20 })
          : releaseTokens(handle.db, { ...key, reserved: 100 }),
      ),
    );
    expect(await usage(handle.db, RACE)).toMatchObject({
      reservedTokens: 0,
      usedTokens: 400,
      inputTokens: 300,
      outputTokens: 100,
      requests: 5,
    });
    expect(await holds(handle.db, RACE)).toBe(0);
  });
});
