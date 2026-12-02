import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import type { TextTranscription } from '@pintell/contracts';
import { createDatabase, type DatabaseHandle } from '@pintell/db';
import { documents, documentTexts, organizations } from '@pintell/db/schema';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleScanStore, type StoredScan } from './scan-store.js';

// A scan uploaded a second time: which earlier transcription the scan store
// hands over, against a real PostgreSQL (a throwaway database on the
// TEST_DATABASE_URL server, migrated and dropped afterwards). Skipped when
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
const VERSION = 'transcribe-v3';
const RECORD: TextTranscription = {
  model: 'claude-opus-5',
  promptVersion: VERSION,
  pages: 2,
  missingPages: [],
  illegibleMarks: 0,
  inputTokens: 3300,
  outputTokens: 2500,
  costUsd: 0.08,
  pageSpans: [{ page: 1, start: 0, end: 18 }],
};

function bytes(): string {
  return randomBytes(32).toString('hex');
}

describe.skipIf(SERVER_URL === '')('an earlier transcription of the same scan (PostgreSQL)', () => {
  const name = `pintell_scan_earlier_it_${randomBytes(4).toString('hex')}`;
  const organization = `org_${randomBytes(4).toString('hex')}`;
  const otherOrganization = `org_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;
  let store: DrizzleScanStore;

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
    store = new DrizzleScanStore(handle.db);
    await handle.db.insert(organizations).values([
      { id: organization, name: 'Scan Test' },
      { id: otherOrganization, name: 'Another Firm' },
    ]);
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  /** An upload of the file named by `sha256`; given `text`, transcribed and readable. */
  async function upload(
    sha256: string | null,
    options: {
      organizationId?: string;
      text?: string;
      record?: TextTranscription;
      at?: Date;
    } = {},
  ): Promise<StoredScan> {
    const id = randomUUID();
    const ownerOrganizationId = options.organizationId ?? organization;
    const status = options.text === undefined ? 'no_text' : 'fetched';
    await handle.db.insert(documents).values({
      id,
      origin: 'uploaded',
      ownerOrganizationId,
      sha256,
      status,
      format: 'pdf',
      pageCount: 2,
      hasTextLayer: false,
    });
    if (options.text !== undefined) {
      await handle.db.insert(documentTexts).values({
        documentId: id,
        text: options.text,
        truncated: false,
        source: 'transcribed',
        transcription: options.record ?? RECORD,
        extractedAt: options.at ?? new Date('2026-11-20T09:00:00.000Z'),
      });
    }
    return {
      id,
      origin: 'uploaded',
      ownerOrganizationId,
      uploadedByUserId: null,
      status,
      format: 'pdf',
      pageCount: 2,
      storageKey: null,
      filename: null,
      lastError: null,
    };
  }

  it("hands over the organization's latest whole transcription of the same bytes, at no cost", async () => {
    const file = bytes();
    await upload(file, { text: 'older', at: new Date('2026-11-01T09:00:00.000Z') });
    const latest = await upload(file, { text: 'Terms of Reference' });
    const scan = await upload(file);

    expect(await store.earlierTranscription(scan, VERSION)).toEqual({
      documentId: latest.id,
      text: {
        text: 'Terms of Reference',
        truncated: false,
        note: null,
        // What made the text, kept; what it cost, not charged twice.
        transcription: { ...RECORD, inputTokens: 0, outputTokens: 0, costUsd: 0 },
      },
    });
  });

  it('hands over nothing but a whole, current transcription the same organization made', async () => {
    const file = bytes();
    await upload(file, { organizationId: otherOrganization, text: 'theirs' });
    await upload(file, { text: 'gaps', record: { ...RECORD, missingPages: [2] } });
    await upload(file, {
      text: 'old prompt',
      record: { ...RECORD, promptVersion: 'transcribe-v2' },
    });
    await upload(bytes(), { text: 'another file' });
    // Not yet transcribed itself.
    await upload(file);

    expect(await store.earlierTranscription(await upload(file), VERSION)).toBeNull();
    // Nor a file whose bytes were never hashed.
    await upload(null, { text: 'unhashed' });
    expect(await store.earlierTranscription(await upload(null), VERSION)).toBeNull();
  });
});
