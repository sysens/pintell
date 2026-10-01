import { buffer } from 'node:stream/consumers';

import { ensureError } from '@pintell/contracts';
import { createDatabase } from '@pintell/db';
import { documents } from '@pintell/db/schema';
import { extractDocument } from '@pintell/documents/extract';
import { ObjectStore } from '@pintell/documents/storage';
import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm';

import { loadWorkerEnv } from '../config/env.js';
import { extractedContent } from '../processors/harvest/document-outcome.js';
import { DrizzleDocumentStore } from '../processors/harvest/document-store.js';

/**
 * `node --env-file=.env apps/worker/dist/scripts/reextract-stored-documents.js`
 * — the one-off after a release that teaches the extractors a new format
 * (DOC and XLS): every stored document no extractor could read is read again
 * from its stored bytes, on the same isolated threads the worker uses, and
 * its row and text are replaced. Nothing is fetched again. Extraction of the
 * notices linking it follows through the usual sweep.
 */
async function main(): Promise<void> {
  const env = loadWorkerEnv();
  const handle = createDatabase({
    url: env.DATABASE_URL,
    maxConnections: 2,
    applicationName: 'pintell-reextract',
  });
  const objects = ObjectStore.fromConfig({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    bucket: env.S3_BUCKET,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  });
  try {
    const store = new DrizzleDocumentStore(handle.db);
    const unread = await handle.db
      .select({
        id: documents.id,
        storageKey: documents.storageKey,
        sha256: documents.sha256,
        sizeBytes: documents.sizeBytes,
        contentType: documents.contentType,
        httpStatus: documents.httpStatus,
        attempts: documents.attempts,
      })
      .from(documents)
      .where(
        and(
          eq(documents.status, 'no_text'),
          isNotNull(documents.storageKey),
          or(isNull(documents.format), eq(documents.format, 'doc'), eq(documents.format, 'xls')),
        ),
      )
      .orderBy(asc(documents.id));
    const read: { id: string; format: string | null; chars: number; status: string }[] = [];
    for (const row of unread) {
      const object = row.storageKey === null ? null : await objects.getObjectStream(row.storageKey);
      if (object === null || row.storageKey === null || row.sha256 === null) {
        continue;
      }
      const bytes = new Uint8Array(await buffer(object.body));
      const content = extractedContent(
        await extractDocument(bytes, { contentType: row.contentType, isolate: true }),
      );
      await store.saveContent(
        row.id,
        {
          sha256: row.sha256,
          storageKey: row.storageKey,
          sizeBytes: row.sizeBytes ?? bytes.byteLength,
          contentType: row.contentType,
          httpStatus: row.httpStatus,
          filename: null,
        },
        content,
        row.attempts,
        new Date(),
      );
      read.push({
        id: row.id,
        format: content.format,
        chars: content.text.length,
        status: content.status,
      });
    }
    process.stdout.write(`${JSON.stringify({ candidates: unread.length, read }, null, 2)}\n`);
  } finally {
    await handle.close();
  }
}

try {
  await main();
} catch (caught) {
  const failure = ensureError(caught);
  process.stderr.write(`Re-extraction failed: ${failure.stack ?? failure.message}\n`);
  process.exitCode = 1;
}
