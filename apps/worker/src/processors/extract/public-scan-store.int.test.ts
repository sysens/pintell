import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import { createDatabase, type DatabaseHandle } from '@pintell/db';
import {
  analysisRequests,
  documents,
  noticeDocuments,
  notices,
  organizations,
} from '@pintell/db/schema';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PUBLIC_SCAN_LOST_MS } from './public-scan-rules.js';
import { DrizzlePublicScanStore } from './public-scan-store.js';

// The public scans the extraction sweep weighs, against a real PostgreSQL: a
// throwaway database on the TEST_DATABASE_URL server, migrated from
// packages/db/migrations and dropped afterwards. Skipped when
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
const NOW = new Date('2026-12-01T09:00:00.000Z');
const FOCUS = { members: ['Uzbekistan', 'Kazakhstan'], requested: false };
const REQUESTED = { members: null, requested: true };

describe.skipIf(SERVER_URL === '')('the public scan store (PostgreSQL)', () => {
  const name = `pintell_public_scan_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;
  let store: DrizzlePublicScanStore;
  const ids = {
    scan: randomUUID(),
    text: randomUUID(),
    elsewhere: randomUUID(),
    closed: randomUUID(),
  };

  async function notice(id: string, country: string, deadlineAt: Date): Promise<void> {
    await handle.db.insert(notices).values({
      id,
      source: 'ebrd',
      lastSyncedAt: NOW,
      noticeType: 'Invitation for Bids',
      title: id,
      countries: [country],
      deadlineAt,
    });
  }

  async function captured(id: string, values: Partial<typeof documents.$inferInsert>) {
    await handle.db.insert(documents).values({
      id,
      origin: 'captured',
      sourceKey: `ebrd:${id}`,
      status: 'no_text',
      format: 'pdf',
      pageCount: 5,
      hasTextLayer: false,
      storageKey: `documents/${id}.pdf`,
      lastError: 'no usable text layer',
      ...values,
    });
  }

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
    store = new DrizzlePublicScanStore(handle.db);
    const open = new Date('2026-12-29T00:00:00.000Z');
    await notice('EBRD-UZ', 'Uzbekistan', open);
    await notice('EBRD-MN', 'Mongolia', open);
    await notice('EBRD-PAST', 'Uzbekistan', new Date('2026-11-01T00:00:00.000Z'));
    await captured(ids.scan, {});
    await captured(ids.text, { status: 'fetched', hasTextLayer: true, textChars: 5_000 });
    await captured(ids.elsewhere, {});
    await captured(ids.closed, {});
    await handle.db.insert(noticeDocuments).values([
      { noticeId: 'EBRD-UZ', documentId: ids.scan, kind: 'tor' },
      { noticeId: 'EBRD-UZ', documentId: ids.text, kind: 'other' },
      { noticeId: 'EBRD-MN', documentId: ids.elsewhere, kind: 'tor' },
      { noticeId: 'EBRD-PAST', documentId: ids.closed, kind: 'tor' },
    ]);
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  it('reads the open notices of the scope that link a scan, with every document they link', async () => {
    const found = await store.scopeNotices(NOW, FOCUS);
    expect(found.map((notice) => notice.noticeId)).toEqual(['EBRD-UZ']);
    const files = [...(found[0]?.files ?? [])].sort((a, b) => a.textChars - b.textChars);
    expect(files).toEqual([
      expect.objectContaining({
        id: ids.scan,
        kind: 'tor',
        status: 'no_text',
        pageCount: 5,
        stored: true,
        mirrored: false,
        lastError: 'no usable text layer',
      }),
      expect.objectContaining({ id: ids.text, status: 'fetched', textChars: 5_000 }),
    ]);
    // Asked for by no organization, a tender outside the focus is in no requested scope.
    expect(await store.scopeNotices(NOW, REQUESTED)).toEqual([]);
  });

  it('adds a tender an organization asked about, whatever its country, and reads one notice alone', async () => {
    await handle.db.insert(organizations).values({ id: 'org_scan_it', name: 'Scan Test' });
    await handle.db
      .insert(analysisRequests)
      .values({ organizationId: 'org_scan_it', noticeId: 'EBRD-MN' });
    const both = await store.scopeNotices(NOW, { ...FOCUS, requested: true });
    expect(both.map((notice) => notice.noticeId)).toEqual(['EBRD-MN', 'EBRD-UZ']);
    const one = await store.scopeNotices(NOW, REQUESTED, 'EBRD-MN');
    expect(one.map((notice) => [notice.noticeId, notice.files.map((file) => file.id)])).toEqual([
      ['EBRD-MN', [ids.elsewhere]],
    ]);
    expect(await store.scopeNotices(NOW, FOCUS, 'EBRD-MN')).toEqual([]);
  });

  it('marks a scan queued, and only a scan', async () => {
    expect(await store.markQueued(ids.scan, 5, NOW)).toBe(true);
    const [row] = await handle.db
      .select({ lastError: documents.lastError, lastAttemptAt: documents.lastAttemptAt })
      .from(documents)
      .where(eq(documents.id, ids.scan));
    expect(row).toEqual({
      lastError: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 5 pages`,
      lastAttemptAt: NOW,
    });
    expect(await store.markQueued(ids.text, 5, NOW)).toBe(false);
  });

  it('names the notices still waiting on another of their scans', async () => {
    await store.markQueued(ids.scan, 5, NOW);
    // The ToR beside the queued scan: its notice waits for the scan.
    expect(await store.noticesAwaitingScans(ids.text, NOW)).toEqual(new Set(['EBRD-UZ']));
    // A scan never waits on itself.
    expect(await store.noticesAwaitingScans(ids.scan, NOW)).toEqual(new Set());
    // A mark old enough to belong to a lost job keeps nobody waiting.
    const later = new Date(NOW.getTime() + PUBLIC_SCAN_LOST_MS + 1000);
    expect(await store.noticesAwaitingScans(ids.text, later)).toEqual(new Set());
    // The notice as its pass asks: some scan of it is still being transcribed.
    expect(await store.noticeAwaitsScans('EBRD-UZ', NOW)).toBe(true);
    expect(await store.noticeAwaitsScans('EBRD-UZ', later)).toBe(false);
    expect(await store.noticeAwaitsScans('EBRD-MN', NOW)).toBe(false);
  });
});
