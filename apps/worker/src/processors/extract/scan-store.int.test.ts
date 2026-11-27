import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { type TextTranscription, TRANSCRIPTION_QUEUED_PREFIX } from '@pintell/contracts';
import { createDatabase, type DatabaseHandle, recordAiCall } from '@pintell/db';
import { aiCalls, documents, documentTexts } from '@pintell/db/schema';
import { eq } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleDocumentStore } from '../harvest/document-store.js';
import { DrizzleScanStore } from './scan-store.js';

// The scan store against a real PostgreSQL: a throwaway database on the
// TEST_DATABASE_URL server, migrated from packages/db/migrations and dropped
// afterwards. Every test works on a document of its own. Skipped when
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
const NOW = new Date('2026-11-20T09:00:00.000Z');
const RECORD: TextTranscription = {
  model: 'claude-opus-5',
  promptVersion: 'transcribe-v1',
  pages: 9,
  missingPages: [7],
  illegibleMarks: 2,
  inputTokens: 14_826,
  outputTokens: 11_270,
  costUsd: 0.356604,
  pageSpans: [{ page: 1, start: 0, end: 18 }],
};

describe.skipIf(SERVER_URL === '')('the scan store (PostgreSQL)', () => {
  const name = `pintell_scan_it_${randomBytes(4).toString('hex')}`;
  let server: DatabaseHandle;
  let handle: DatabaseHandle;

  beforeAll(async () => {
    server = createDatabase({ url: SERVER_URL, maxConnections: 1 });
    await server.sql`create database ${server.sql(name)}`;
    const url = new URL(SERVER_URL);
    url.pathname = `/${name}`;
    handle = createDatabase({ url: url.toString(), maxConnections: 2 });
    await migrate(handle.db, { migrationsFolder: MIGRATIONS });
  }, 120_000);

  afterAll(async () => {
    await handle.close();
    await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    await server.close();
  });

  /** A scan queued for transcription; the store reads no owner, so a public row will do. */
  async function queuedScan(): Promise<string> {
    const id = randomUUID();
    await handle.db.insert(documents).values({
      id,
      origin: 'mirrored',
      url: `https://bank.test/${id}.pdf`,
      urlHash: id,
      status: 'no_text',
      format: 'pdf',
      pageCount: 9,
      hasTextLayer: false,
      lastError: `${TRANSCRIPTION_QUEUED_PREFIX}a scan of 9 pages`,
    });
    return id;
  }

  async function rows(id: string) {
    const [document] = await handle.db.select().from(documents).where(eq(documents.id, id));
    const [text] = await handle.db
      .select()
      .from(documentTexts)
      .where(eq(documentTexts.documentId, id));
    return { document, text };
  }

  it('stores a transcription as the text, marked transcribed with its record', async () => {
    const id = await queuedScan();
    const note = 'transcription_gaps: pages 7 of 9 not read';
    await new DrizzleScanStore(handle.db).saveText(
      id,
      { text: 'Terms of Reference', truncated: false, note, transcription: RECORD },
      NOW,
    );
    const { document, text } = await rows(id);
    // Readable now, and still the scan it is.
    expect(document).toMatchObject({
      status: 'fetched',
      hasTextLayer: false,
      textChars: 18,
      lastError: note,
      fetchedAt: NOW,
    });
    expect(text).toMatchObject({
      text: 'Terms of Reference',
      source: 'transcribed',
      transcription: RECORD,
    });
    // Read back for the second reading of its quotes: the text, its record, the file.
    await expect(new DrizzleScanStore(handle.db).transcribed(id)).resolves.toEqual({
      storageKey: null,
      text: 'Terms of Reference',
      transcription: RECORD,
    });
  });

  it('gives a scan its text once: a second run changes nothing', async () => {
    const id = await queuedScan();
    const scans = new DrizzleScanStore(handle.db);
    const first = { text: 'first', truncated: false, note: null, transcription: RECORD };
    await scans.saveText(id, first, NOW);
    await scans.saveText(id, { ...first, text: 'second' }, NOW);
    await scans.fail(id, 'service_unavailable: transcription: late', NOW);
    const { document, text } = await rows(id);
    expect(text?.text).toBe('first');
    expect(document).toMatchObject({ status: 'fetched', lastError: null });
  });

  it('lets a parser replace a transcription, mark and record', async () => {
    const id = await queuedScan();
    await new DrizzleScanStore(handle.db).saveText(
      id,
      { text: 'transcribed', truncated: false, note: null, transcription: RECORD },
      NOW,
    );
    await new DrizzleDocumentStore(handle.db).saveContent(
      id,
      {
        sha256: 'a'.repeat(64),
        storageKey: `documents/aa/${'a'.repeat(64)}.pdf`,
        sizeBytes: 10,
        contentType: 'application/pdf',
        httpStatus: 200,
        filename: null,
      },
      {
        status: 'fetched',
        format: 'pdf',
        pageCount: 9,
        hasTextLayer: true,
        text: 'the text layer of a re-published file',
        truncated: false,
        spans: [],
        problem: null,
      },
      1,
      NOW,
    );
    const { text } = await rows(id);
    expect(text).toMatchObject({
      text: 'the text layer of a re-published file',
      source: 'extracted',
      transcription: null,
    });
    // No longer a transcription: nothing of it is read a second time.
    await expect(new DrizzleScanStore(handle.db).transcribed(id)).resolves.toBeNull();
  });

  it('refuses a transcribed text without its record, and a record on an extracted one', async () => {
    const id = await queuedScan();
    const text = { documentId: id, text: 'x' };
    await expect(
      handle.db.insert(documentTexts).values({ ...text, source: 'transcribed' }),
    ).rejects.toThrow();
    await expect(
      handle.db.insert(documentTexts).values({ ...text, transcription: RECORD }),
    ).rejects.toThrow();
  });

  it('logs a transcription call under its own feature', async () => {
    await recordAiCall(handle.db, {
      feature: 'transcription',
      model: 'claude-opus-5',
      status: 'ok',
      failure: null,
      detail: null,
      inputTokens: 14_826,
      outputTokens: 11_270,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.356604,
      durationMs: 97_904,
    });
    const logged = await handle.db
      .select({ feature: aiCalls.feature })
      .from(aiCalls)
      .where(eq(aiCalls.feature, 'transcription'));
    expect(logged).toEqual([{ feature: 'transcription' }]);
  });
});
