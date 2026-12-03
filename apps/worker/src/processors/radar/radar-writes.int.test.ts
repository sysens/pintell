import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { createDatabase, type DatabaseHandle } from '@pintell/db';
import { noticeRadars, notices, projectRadars } from '@pintell/db/schema';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { hasStaleRadars, unprojectedNoticesDue } from './radar-writes.js';

// The radar's stale-row reads against a real PostgreSQL: a throwaway database on the
// TEST_DATABASE_URL server, migrated from packages/db/migrations and dropped afterwards.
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
const NOW = new Date('2026-12-03T10:00:00.000Z');
const SOURCES = {
  noticesCompared: 0,
  awardsCompared: 0,
  sanctionsFetchedAt: null,
  isrDate: null,
  isrSequence: null,
  panelFetchedAt: null,
};

describe.skipIf(SERVER_URL === '')('radar stale-row reads (PostgreSQL)', () => {
  const name = `pintell_radar_writes_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;

  async function notice(
    id: string,
    values: { source?: 'worldbank' | 'adb'; projectId?: string; deleted?: boolean } = {},
  ): Promise<void> {
    await handle.db.insert(notices).values({
      id,
      source: values.source ?? 'worldbank',
      lastSyncedAt: NOW,
      noticeType: 'Request for Expression of Interest',
      title: id,
      projectId: values.projectId ?? null,
      upstreamDeletedAt: values.deleted === true ? NOW : null,
    });
  }

  async function radar(noticeId: string, rulesVersion: number): Promise<void> {
    await handle.db.insert(noticeRadars).values({
      noticeId,
      projectId: null,
      results: [],
      topSeverity: null,
      rulesVersion,
      computedAt: NOW,
    });
  }

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
  });

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  it('sees a rules change through either table, and nothing when every row is current', async () => {
    expect(await hasStaleRadars(handle.db, 4)).toBe(false);
    await handle.db.insert(projectRadars).values({
      projectId: 'P178286',
      results: [],
      sources: SOURCES,
      rulesVersion: 4,
      computedAt: NOW,
    });
    await notice('OP00000001', { projectId: 'P178286' });
    await radar('OP00000001', 4);
    expect(await hasStaleRadars(handle.db, 4)).toBe(false);
    expect(await hasStaleRadars(handle.db, 5)).toBe(true);
    await notice('OP00000002');
    await radar('OP00000002', 3);
    expect(await hasStaleRadars(handle.db, 4)).toBe(true);
  });

  it('lists World Bank notices without a project whose radar is missing or older', async () => {
    await notice('OP00000010');
    await radar('OP00000010', 4);
    await notice('OP00000011');
    await notice('OP00000012', { deleted: true });
    await notice('OP00000013', { source: 'adb' });
    await notice('OP00000014', { projectId: 'P178286' });
    // OP00000002 (no project, rules 3) comes from the test before.
    expect(await unprojectedNoticesDue(handle.db, 4)).toEqual(['OP00000002', 'OP00000011']);
    expect(await unprojectedNoticesDue(handle.db, 5)).toEqual([
      'OP00000002',
      'OP00000010',
      'OP00000011',
    ]);
  });
});
