import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import type { VendorCapability } from '@pintell/contracts';
import { createDatabase, type DatabaseHandle } from '@pintell/db';
import {
  notifications,
  organizationMembers,
  organizations,
  savedSearches,
  users,
  vendorProfiles,
} from '@pintell/db/schema';
import type { DigestFrequency } from '@pintell/jobs';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SystemClock } from '../../infra/clock.js';
import { FixedClock, testContext } from '../../testing/fakes.js';
import { DrizzleReminderStore } from './deadline-reminder.handler.js';
import { DrizzleFreshnessStore, ProfileFreshnessHandler } from './profile-freshness.handler.js';
import { SavedSearchDigestHandler } from './saved-search-digest.handler.js';
import { type DueSearch, DrizzleSavedSearchStore } from './saved-search-store.js';

// The notify stores against a real PostgreSQL: a throwaway database on the
// TEST_DATABASE_URL server, migrated from packages/db/migrations and dropped
// afterwards. Their unit tests run on in-memory stores, so only this suite
// sends the queries: a `Date` the driver cannot bind fails here and nowhere
// else. Every test works on an organization of its own. Skipped when
// TEST_DATABASE_URL is unset.
const SERVER_URL = (process.env.TEST_DATABASE_URL ?? '').trim();
const MIGRATIONS = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'packages',
  'db',
  'migrations',
);
const DAY_MS = 86_400_000;
const SINCE = new Date('2026-11-14T09:00:00.000Z');
const MARK = new Date('2026-11-18T03:00:00.123Z');
const UNTIL = new Date('2026-11-19T03:00:00.456Z');
const LATER = new Date('2026-11-20T03:00:00.789Z');
/** A certificate that lapsed years ago: stale at any date this suite runs. */
const STALE: VendorCapability = {
  scalars: {},
  collections: { certificates: [{ code: 'iso_9001', valid_until_year: 2020 }] },
};
const MATCH = { type: 'saved_search_match', payload: { matches: 3 } };

describe.skipIf(SERVER_URL === '')('the notify stores (PostgreSQL)', () => {
  const name = `pintell_notify_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;
  let searches: DrizzleSavedSearchStore;

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
    searches = new DrizzleSavedSearchStore(handle.db);
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  /** An organization and its one member. */
  async function organization(
    status: 'confirmed' | 'pending' = 'confirmed',
  ): Promise<{ organizationId: string; userId: string }> {
    const key = randomBytes(4).toString('hex');
    const owner = { organizationId: `org_${key}`, userId: `user_${key}` };
    await handle.db.insert(users).values({ id: owner.userId });
    await handle.db
      .insert(organizations)
      .values({ id: owner.organizationId, name: owner.organizationId, status });
    await handle.db.insert(organizationMembers).values(owner);
    return owner;
  }

  /** An organization with a stale profile, reminded of it at each of `remindedAt`. */
  async function profiled(
    status: 'confirmed' | 'pending',
    remindedAt: readonly Date[] = [],
  ): Promise<{ organizationId: string; userId: string }> {
    const owner = await organization(status);
    await handle.db
      .insert(vendorProfiles)
      .values({ organizationId: owner.organizationId, capability: STALE });
    if (remindedAt.length > 0) {
      await handle.db
        .insert(notifications)
        .values(
          remindedAt.map((createdAt) => ({ ...owner, type: 'profile_freshness', createdAt })),
        );
    }
    return owner;
  }

  /** A saved search as the digest reads it, the only one of its organization. */
  async function savedSearch(
    frequency: DigestFrequency,
    lastNotifiedAt: Date | null,
  ): Promise<DueSearch> {
    const owner = await organization();
    await handle.db
      .insert(savedSearches)
      .values({ ...owner, name: 'Road works', filters: {}, frequency, lastNotifiedAt });
    const due = await searches.due(frequency, null, 100);
    const search = due.find((row) => row.organizationId === owner.organizationId);
    if (search === undefined) {
      throw new Error('the saved search is not due');
    }
    return search;
  }

  async function mark(id: string): Promise<Date | null | undefined> {
    const [row] = await handle.db
      .select({ at: savedSearches.lastNotifiedAt })
      .from(savedSearches)
      .where(eq(savedSearches.id, id));
    return row?.at;
  }

  function received(userId: string) {
    return handle.db
      .select({ type: notifications.type, payload: notifications.payload })
      .from(notifications)
      .where(eq(notifications.userId, userId));
  }

  it('offers a profile not reminded since the instant, to the millisecond', async () => {
    const never = await profiled('confirmed');
    const lapsed = await profiled('confirmed', [new Date(SINCE.getTime() - 30 * DAY_MS), SINCE]);
    const justAfter = await profiled('confirmed', [new Date(SINCE.getTime() + 1)]);
    const unconfirmed = await profiled('pending');

    const candidates = await new DrizzleFreshnessStore(handle.db).candidates(SINCE);

    const offered = new Set(candidates.map((candidate) => candidate.organizationId));
    expect(
      [never, lapsed, justAfter, unconfirmed].map((owner) => offered.has(owner.organizationId)),
    ).toEqual([true, true, false, false]);
    expect(
      candidates.find((candidate) => candidate.organizationId === never.organizationId),
    ).toEqual({ organizationId: never.organizationId, capability: STALE });
  });

  it('reminds a firm of its stale profile once, and holds the next run back', async () => {
    const owner = await profiled('confirmed');
    // The reminder is stamped by the database's clock, so the job runs at the real time.
    const handler = new ProfileFreshnessHandler(
      new DrizzleFreshnessStore(handle.db),
      new DrizzleReminderStore(handle.db),
      new SystemClock(),
    );

    await handler.handle();
    expect(await received(owner.userId)).toMatchObject([
      {
        type: 'profile_freshness',
        payload: { items: [{ kind: 'certificate_expired', subject: 'iso_9001' }] },
      },
    ]);

    await handler.handle();
    expect(await received(owner.userId)).toHaveLength(1);
  });

  it('advances a mark that is already set and stores the notification, once', async () => {
    const search = await savedSearch('weekly', MARK);
    expect(search.lastNotifiedAt).toEqual(MARK);

    expect(await searches.deliver(search, UNTIL, MATCH)).toBe(true);
    expect(await mark(search.id)).toEqual(UNTIL);
    // An overlapping run still holds the old mark: it loses and announces nothing.
    expect(await searches.deliver(search, LATER, MATCH)).toBe(false);
    expect(await mark(search.id)).toEqual(UNTIL);
    expect(await received(search.userId)).toEqual([MATCH]);
  });

  it('advances a search never announced, with nothing to say', async () => {
    const search = await savedSearch('weekly', null);

    expect(await searches.deliver(search, UNTIL, null)).toBe(true);
    expect(await mark(search.id)).toEqual(UNTIL);
    expect(await searches.deliver(search, LATER, null)).toBe(false);
    expect(await received(search.userId)).toEqual([]);
  });

  it('runs the digest twice in a row, the second from the mark the first left', async () => {
    // The only `instant` search of this database, so the job's counts are its own.
    const search = await savedSearch('instant', null);
    const clock = new FixedClock(UNTIL);
    const handler = new SavedSearchDigestHandler(searches, clock);
    const run = () => handler.handle({ frequency: 'instant' }, testContext({ queue: 'notify' }));
    const quiet = { frequency: 'instant', searches: 1, notified: 0, invalid: 0, raced: 0 };

    expect(await run()).toEqual(quiet);
    expect(await mark(search.id)).toEqual(UNTIL);
    clock.current = LATER;
    expect(await run()).toEqual(quiet);
    expect(await mark(search.id)).toEqual(LATER);
  });
});
