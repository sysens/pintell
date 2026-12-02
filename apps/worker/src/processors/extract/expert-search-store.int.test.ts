import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import type { ErrorCode, StoredSearchPosition } from '@pintell/contracts';
import { createDatabase, type DatabaseHandle } from '@pintell/db';
import { documents, expertSearches, organizations } from '@pintell/db/schema';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { storedPosition } from './__fixtures__/stored-position.js';
import { DrizzleExpertSearchStore, type PendingSearch } from './expert-search-store.js';

// The expert search store against a real PostgreSQL: a throwaway database on
// the TEST_DATABASE_URL server, migrated from packages/db/migrations and
// dropped afterwards. Skipped when TEST_DATABASE_URL is unset.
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

function positions(...titles: string[]): StoredSearchPosition[] {
  return titles.map((title) => storedPosition({ title }));
}

function bytes(): string {
  return randomBytes(32).toString('hex');
}

describe.skipIf(SERVER_URL === '')('the expert search store (PostgreSQL)', () => {
  const name = `pintell_expert_search_it_${randomBytes(4).toString('hex')}`;
  const organization = `org_${randomBytes(4).toString('hex')}`;
  const otherOrganization = `org_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;
  let store: DrizzleExpertSearchStore;

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
    store = new DrizzleExpertSearchStore(handle.db);
    await handle.db.insert(organizations).values([
      { id: organization, name: 'Search Test' },
      { id: otherOrganization, name: 'Another Firm' },
    ]);
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  /** A search of a file of its own (one search per document), with the file's bytes named by `sha256`. */
  async function search(
    sha256: string | null,
    reading: {
      organizationId?: string;
      readAt?: Date | null;
      failureCode?: ErrorCode | null;
      positions?: StoredSearchPosition[];
      model?: string | null;
    } = {},
  ): Promise<PendingSearch> {
    const documentId = randomUUID();
    await handle.db.insert(documents).values({
      id: documentId,
      origin: 'mirrored',
      url: `https://bank.test/${documentId}.pdf`,
      urlHash: documentId,
      sha256,
    });
    const organizationId = reading.organizationId ?? organization;
    const readAt = reading.readAt ?? null;
    const [row] = await handle.db
      .insert(expertSearches)
      .values({
        organizationId,
        documentId,
        title: 'Road supervision',
        readAt,
        failureCode: reading.failureCode ?? null,
        positions: reading.positions ?? [],
        model: reading.model ?? null,
      })
      .returning({ id: expertSearches.id });
    return { id: row?.id ?? '', organizationId, documentId, readAt };
  }

  it("takes the organization's latest reading that found positions in the same bytes", async () => {
    const file = bytes();
    await search(file, {
      readAt: new Date('2026-11-01T09:00:00.000Z'),
      positions: positions('Team Leader'),
      model: 'claude-sonnet-5',
    });
    const latest = await search(file, {
      readAt: new Date('2026-11-10T09:00:00.000Z'),
      positions: positions('Team Leader', 'Bridge Engineer'),
      model: 'claude-sonnet-5-5',
    });
    const current = await search(file);

    expect(await store.earlierReading(current)).toEqual({
      searchId: latest.id,
      positions: positions('Team Leader', 'Bridge Engineer'),
      model: 'claude-sonnet-5-5',
    });
  });

  it('takes nothing but a found reading of the same bytes by the same organization', async () => {
    const file = bytes();
    const read = new Date('2026-11-10T09:00:00.000Z');
    // Another organization's reading of the very same file.
    await search(file, {
      organizationId: otherOrganization,
      readAt: read,
      positions: positions('Team Leader'),
    });
    // A reading that failed, one that found nothing, one not done yet.
    await search(file, { readAt: read, failureCode: 'quota_exhausted' });
    await search(file, { readAt: read });
    await search(file, { positions: positions('Team Leader') });
    // A reading of another file.
    await search(bytes(), { readAt: read, positions: positions('Team Leader') });
    const current = await search(file);

    expect(await store.earlierReading(current)).toBeNull();
    // Nor itself, once read.
    const once = await search(bytes(), { readAt: read, positions: positions('Team Leader') });
    expect(await store.earlierReading(once)).toBeNull();
  });

  it('matches no file whose bytes were never hashed', async () => {
    const read = new Date('2026-11-10T09:00:00.000Z');
    await search(null, { readAt: read, positions: positions('Team Leader') });
    expect(await store.earlierReading(await search(null))).toBeNull();
  });
});
