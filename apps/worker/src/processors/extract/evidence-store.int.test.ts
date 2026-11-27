import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import type { StoredExpertEvidence } from '@pintell/contracts';
import { createDatabase, type DatabaseHandle } from '@pintell/db';
import {
  documents,
  expertCategories,
  experts,
  expertSearches,
  expertSearchEvidence,
  organizations,
} from '@pintell/db/schema';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleEvidenceStore } from './evidence-store.js';

// The evidence store against a real PostgreSQL: a throwaway database on the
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

function check(overrides: Partial<StoredExpertEvidence> = {}): StoredExpertEvidence {
  return {
    requirementsKey: 'v1-11111111',
    items: [
      { requirement: 'role', outcome: 'met', quote: 'Team Leader', reason: 'Leads teams.' },
      { requirement: 'education', outcome: 'unknown', quote: null, reason: 'No degree listed.' },
    ],
    model: 'claude-opus-5',
    promptVersion: 'expert-evidence-v1',
    checkedAt: '2026-11-27T09:00:00.000Z',
    ...overrides,
  };
}

describe.skipIf(SERVER_URL === '')('the evidence store (PostgreSQL)', () => {
  const name = `pintell_evidence_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;
  let store: DrizzleEvidenceStore;
  const notes = new RunNotes();
  const organizationId = `org_${randomBytes(4).toString('hex')}`;
  let categoryId: string;

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
    // The store asks Redis for `del` and `set` only.
    store = new DrizzleEvidenceStore(handle.db, notes as never);
    await handle.db.insert(organizations).values({ id: organizationId, name: 'Evidence Test' });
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

  async function search(): Promise<string> {
    const documentId = randomUUID();
    await handle.db.insert(documents).values({
      id: documentId,
      origin: 'mirrored',
      url: `https://bank.test/${documentId}.pdf`,
      urlHash: documentId,
    });
    const [row] = await handle.db
      .insert(expertSearches)
      .values({ organizationId, documentId, title: 'Road supervision' })
      .returning({ id: expertSearches.id });
    return row?.id ?? '';
  }

  async function expert(): Promise<string> {
    const [row] = await handle.db
      .insert(experts)
      .values({ fullName: 'Test Expert', identityKey: randomBytes(32).toString('hex'), categoryId })
      .returning({ id: experts.id });
    return row?.id ?? '';
  }

  function stored(searchId: string) {
    return handle.db
      .select()
      .from(expertSearchEvidence)
      .where(eq(expertSearchEvidence.searchId, searchId));
  }

  it('keeps a check under its search, position and expert, and says who was checked', async () => {
    const [searchId, first, second] = await Promise.all([search(), expert(), expert()]);
    await store.save(searchId, 'p1', first, check());
    await store.save(searchId, 'p1', second, check({ requirementsKey: 'v1-22222222' }));
    await store.save(searchId, 'p2', first, check());

    expect(await store.checked(searchId, 'p1')).toEqual(
      new Map([
        [first, 'v1-11111111'],
        [second, 'v1-22222222'],
      ]),
    );
    expect(await store.checked(searchId, 'p3')).toEqual(new Map());
    const rows = await stored(searchId);
    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.expertId === first && row.positionId === 'p1')).toMatchObject({
      items: check().items,
      model: 'claude-opus-5',
      promptVersion: 'expert-evidence-v1',
      checkedAt: new Date('2026-11-27T09:00:00.000Z'),
    });
  });

  it('replaces the check of an expert read again for another wording', async () => {
    const [searchId, expertId] = await Promise.all([search(), expert()]);
    await store.save(searchId, 'p1', expertId, check());
    await store.save(
      searchId,
      'p1',
      expertId,
      check({
        requirementsKey: 'v1-33333333',
        items: [{ requirement: 'role', outcome: 'unmet', quote: 'Accountant', reason: 'Other.' }],
        checkedAt: '2026-11-28T10:00:00.000Z',
      }),
    );
    const rows = await stored(searchId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      requirementsKey: 'v1-33333333',
      items: [{ requirement: 'role', outcome: 'unmet', quote: 'Accountant', reason: 'Other.' }],
      checkedAt: new Date('2026-11-28T10:00:00.000Z'),
    });
  });

  it('refuses a check that is not in the shape the search shows', async () => {
    const [searchId, expertId] = await Promise.all([search(), expert()]);
    const malformed = check({ items: [{ requirement: 'role', outcome: 'yes' }] as never });
    await expect(store.save(searchId, 'p1', expertId, malformed)).rejects.toThrow();
    await expect(store.save(searchId, 'position-1', expertId, check())).rejects.toThrow();
    expect(await stored(searchId)).toEqual([]);
  });

  it('drops the checks with their search, and an expert`s with the expert', async () => {
    const [searchId, kept, removed] = await Promise.all([search(), expert(), expert()]);
    await store.save(searchId, 'p1', kept, check());
    await store.save(searchId, 'p1', removed, check());
    await handle.db.delete(experts).where(eq(experts.id, removed));
    expect((await stored(searchId)).map((row) => row.expertId)).toEqual([kept]);
    await handle.db.delete(expertSearches).where(eq(expertSearches.id, searchId));
    expect(await stored(searchId)).toEqual([]);
  });

  it('ends a run by clearing its note, or leaving why it failed', async () => {
    const run = { searchId: randomUUID(), positionId: 'p1' };
    const [key] = [`pintell:expert-evidence:v1:run:${run.searchId}:p1`];
    notes.notes.set(key, 'running');
    await store.finish(run, null);
    expect(notes.notes.has(key)).toBe(false);
    await store.finish(run, 'quota_exhausted');
    expect(notes.notes.get(key)).toBe('failed:quota_exhausted');
  });
});
