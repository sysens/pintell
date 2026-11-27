import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { createDatabase, type DatabaseHandle } from '@pintell/db';
import { expertCategories, expertLookups, experts, organizations } from '@pintell/db/schema';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleExpertLookupStore, type LookupFound } from './lookup-store.js';

// The lookup store against a real PostgreSQL: a throwaway database on the
// TEST_DATABASE_URL server, migrated from packages/db/migrations and dropped
// afterwards. Skipped when TEST_DATABASE_URL is unset.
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

/** The run notes a store leaves, in place of Redis. */
class RunNotes {
  readonly notes = new Map<string, string>();
  del(key: string): Promise<number> {
    return Promise.resolve(Number(this.notes.delete(key)));
  }
  set(key: string, value: string): Promise<'OK'> {
    this.notes.set(key, value);
    return Promise.resolve('OK');
  }
}

describe.skipIf(SERVER_URL === '')('the expert lookup store (PostgreSQL)', () => {
  const name = `pintell_lookup_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;
  let store: DrizzleExpertLookupStore;
  const notes = new RunNotes();
  const organizationId = `org_${randomBytes(4).toString('hex')}`;
  let categoryId: string;

  const found = (overrides: Partial<LookupFound> = {}): LookupFound => ({
    organizationId,
    userId: 'user_nobody_mirrored',
    positions: [
      {
        title: 'Resident Engineer',
        employer: 'Consult JV',
        location: null,
        startDate: '2025-09',
        description: 'Project: Rehabilitation of the R34 road.',
      },
    ],
    project: {
      name: 'Rehabilitation of the R34 road',
      country: 'Moldova',
      funder: 'EBRD',
      summary: null,
      endDate: '2027-12',
      endDateSource: {
        url: 'https://consult.example/r34',
        title: 'Supervision of R34',
        quote: 'to be completed by December 2027',
        kind: 'consultant',
        published: '2026-06-26',
      },
      otherEndDate: null,
    },
    workEmail: {
      address: 't.expert@consult.example',
      status: 'verified',
      provider: 'provider-a',
      confirmedBy: 'provider-c',
      atEmployer: true,
    },
    personalEmail: null,
    costMicro: 97_500,
    callIds: ['call-1', 'call-2'],
    checkedAt: new Date('2026-11-27T09:00:00.000Z'),
    ...overrides,
  });

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
    // The store asks Redis for `del` and `set` only.
    store = new DrizzleExpertLookupStore(handle.db, notes as never);
    await handle.db.insert(organizations).values({ id: organizationId, name: 'Lookup Test' });
    const [category] = await handle.db
      .insert(expertCategories)
      .values({ slug: 'team-leader', nameEn: 'Team Leader', nameUz: '', nameRu: '' })
      .returning({ id: expertCategories.id });
    categoryId = category?.id ?? '';
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  async function expert(linkedinUrl: string | null): Promise<string> {
    const [row] = await handle.db
      .insert(experts)
      .values({
        fullName: 'Test Expert',
        identityKey: randomBytes(32).toString('hex'),
        categoryId,
        linkedinUrl,
      })
      .returning({ id: experts.id });
    return row?.id ?? '';
  }

  function stored(expertId: string) {
    return handle.db.select().from(expertLookups).where(eq(expertLookups.expertId, expertId));
  }

  it('says whom a lookup is about, and nothing of an expert it does not hold', async () => {
    const id = await expert(`https://www.linkedin.com/in/${randomBytes(4).toString('hex')}`);
    expect(await store.expert(id)).toMatchObject({ id, fullName: 'Test Expert' });
    expect((await store.expert(await expert(null)))?.linkedinUrl).toBeNull();
    expect(await store.expert(randomUUID())).toBeNull();
  });

  it('keeps what was found, with the organization that asked and a member it does not know as unknown', async () => {
    const id = await expert(null);
    await store.save(id, found());
    const [row] = await stored(id);
    expect(row).toMatchObject({
      organizationId,
      // No such user is mirrored: recorded as unknown rather than refused on the key.
      requestedByUserId: null,
      positions: found().positions,
      project: found().project,
      workEmail: found().workEmail,
      personalEmail: null,
      costMicro: 97_500,
      callIds: ['call-1', 'call-2'],
      checkedAt: new Date('2026-11-27T09:00:00.000Z'),
    });
  });

  it('replaces the lookup of an expert looked up again', async () => {
    const id = await expert(null);
    await store.save(id, found());
    await store.save(
      id,
      found({
        organizationId: 'org_gone',
        project: null,
        personalEmail: {
          address: 'p@mail.example',
          status: 'unverified',
          provider: null,
          confirmedBy: null,
          atEmployer: null,
        },
        costMicro: 1000,
        callIds: [],
        checkedAt: new Date('2026-12-28T10:00:00.000Z'),
      }),
    );
    const rows = await stored(id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      organizationId: null,
      project: null,
      personalEmail: {
        address: 'p@mail.example',
        status: 'unverified',
        provider: null,
        confirmedBy: null,
        atEmployer: null,
      },
      costMicro: 1000,
      checkedAt: new Date('2026-12-28T10:00:00.000Z'),
    });
  });

  it('refuses a lookup that is not in the shape the page shows', async () => {
    const id = await expert(null);
    const malformed = found({ workEmail: { address: 'x', status: 'sure' } as never });
    await expect(store.save(id, malformed)).rejects.toThrow();
    await expect(
      store.save(id, found({ positions: [{ title: 'Engineer', startDate: 'Sep 2025' }] as never })),
    ).rejects.toThrow();
    expect(await stored(id)).toEqual([]);
  });

  it('drops the lookup with its expert, and ends a run by clearing its note or leaving why', async () => {
    const id = await expert(null);
    await store.save(id, found());
    await handle.db.delete(experts).where(eq(experts.id, id));
    expect(await stored(id)).toEqual([]);

    const key = `pintell:expert-lookup:v1:run:${id}`;
    notes.notes.set(key, 'running');
    await store.finish(id, null);
    expect(notes.notes.has(key)).toBe(false);
    await store.finish(id, 'service_unavailable');
    expect(notes.notes.get(key)).toBe('failed:service_unavailable');
  });
});
