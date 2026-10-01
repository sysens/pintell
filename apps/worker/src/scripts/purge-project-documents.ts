import { setTimeout as delay } from 'node:timers/promises';

import { ensureError } from '@pintell/contracts';
import { createDatabase, type Database } from '@pintell/db';
import {
  chunks,
  documents,
  evaluationCriteria,
  expertPositions,
  extractionRuns,
  noticeDocuments,
  requiredDocuments,
  requirements,
} from '@pintell/db/schema';
import { ObjectStore } from '@pintell/documents/storage';
import { and, asc, count, eq, inArray, isNotNull, notInArray, type SQL, sql } from 'drizzle-orm';

import { loadWorkerEnv } from '../config/env.js';

/**
 * `node --env-file=.env apps/worker/dist/scripts/purge-project-documents.js [--apply] [--batch N]`
 * — removes mirrored World Bank project documents (`kind = 'project_doc'`)
 * and their stored files, while preserving tender materials and ESRS even if
 * they were classified as project documents. The project page links to the
 * Bank's own copies; `project_documents`, the list it shows, is untouched.
 *
 * A dry run by default: it prints what would go. `--apply` deletes batch by
 * batch — each file first, then its row (texts, spans, chunks and notice links
 * cascade; extraction rows keep their quote and lose only the document id), so
 * a stop at any point leaves nothing half-done and a re-run resumes. A project
 * document a notice links is the notice's own and is kept, as is a stored file
 * another document shares (files are content-addressed).
 */

const DEFAULT_BATCH = 100;
/** Parallel object deletions: gentle on the store, quick enough for thousands. */
const OBJECT_CONCURRENCY = 8;
/** A breather between batches, so checkpoints keep up on a slow disk. */
const PAUSE_MS = 1000;

const PROJECT_DOC = eq(documents.kind, 'project_doc');
/** A few ESRS files were classified as project_doc; keep those and tender files. */
const PROTECTED_NAME =
  '(^|[^[:alnum:]])(tor|rfp|eoi|esr|esrs)($|[^[:alnum:]])|terms[-_ ]of[-_ ]reference|request[-_ ]for[-_ ]proposals|expressions?[-_ ]of[-_ ]interest|template|environmental[-_ ]and[-_ ]social[-_ ]review[-_ ]summary';
const PROTECTED = sql`concat_ws(' ', ${documents.title}, ${documents.filename}, ${documents.url}) ~* ${PROTECTED_NAME}`;
/** Not a document some notice links: that one belongs to the notice. */
const UNLINKED = sql`not exists (select 1 from ${noticeDocuments} where ${noticeDocuments.documentId} = ${documents.id})`;
const PURGEABLE = and(PROJECT_DOC, UNLINKED, sql`not (${PROTECTED})`);

interface Batch {
  readonly ids: readonly string[];
  /** Keys only this batch's rows hold, with the size stored for each. */
  readonly objects: ReadonlyMap<string, number>;
}

function numberOf(value: string | number | null | undefined): number {
  return Number(value ?? 0);
}

async function dryRun(db: Database): Promise<void> {
  const byStatus = await db
    .select({
      status: documents.status,
      rows: count(),
      stored: count(documents.storageKey),
      bytes: sql<string>`coalesce(sum(${documents.sizeBytes}), 0)`,
    })
    .from(documents)
    .where(PURGEABLE)
    .groupBy(documents.status);
  const [linked] = await db
    .select({ rows: count() })
    .from(documents)
    .where(and(PROJECT_DOC, sql`not (${UNLINKED})`));
  const [protectedDocuments] = await db
    .select({ rows: count(), bytes: sql<string>`coalesce(sum(${documents.sizeBytes}), 0)` })
    .from(documents)
    .where(and(PROJECT_DOC, PROTECTED));
  const idsOf = db.select({ id: documents.id }).from(documents).where(PURGEABLE);
  const [shared] = await db
    .select({ keys: sql<string>`count(distinct ${documents.storageKey})` })
    .from(documents)
    .where(
      and(
        notInArray(documents.id, idsOf),
        inArray(
          documents.storageKey,
          db
            .select({ key: documents.storageKey })
            .from(documents)
            .where(and(PURGEABLE, isNotNull(documents.storageKey))),
        ),
      ),
    );
  const refs = async (table: SQL, column: SQL): Promise<number> => {
    const [row] = await db.execute<{ rows: string }>(
      sql`select count(*) as rows from ${table} where ${column} in (${idsOf})`,
    );
    return numberOf(row?.rows);
  };
  const report = {
    byStatus: byStatus.map((row) => ({ ...row, bytes: numberOf(row.bytes) })),
    rows: byStatus.reduce((total, row) => total + row.rows, 0),
    bytes: byStatus.reduce((total, row) => total + numberOf(row.bytes), 0),
    keptLinkedFromNotices: linked?.rows ?? 0,
    keptProtected: {
      rows: protectedDocuments?.rows ?? 0,
      bytes: numberOf(protectedDocuments?.bytes),
    },
    filesSharedWithOtherDocumentsKept: numberOf(shared?.keys),
    chunks: await refs(sql`${chunks}`, sql`${chunks.documentId}`),
    extractionReferencesNulled: {
      requirements: await refs(sql`${requirements}`, sql`${requirements.sourceDocumentId}`),
      expertPositions: await refs(
        sql`${expertPositions}`,
        sql`${expertPositions.sourceDocumentId}`,
      ),
      evaluationCriteria: await refs(
        sql`${evaluationCriteria}`,
        sql`${evaluationCriteria.sourceDocumentId}`,
      ),
      requiredDocuments: await refs(
        sql`${requiredDocuments}`,
        sql`${requiredDocuments.sourceDocumentId}`,
      ),
      extractionRuns: await refs(sql`${extractionRuns}`, sql`${extractionRuns.documentId}`),
    },
  };
  process.stdout.write(`${JSON.stringify({ dryRun: true, ...report }, null, 2)}\n`);
}

async function nextBatch(db: Database, size: number): Promise<Batch> {
  const rows = await db
    .select({ id: documents.id, key: documents.storageKey, bytes: documents.sizeBytes })
    .from(documents)
    .where(PURGEABLE)
    .orderBy(asc(documents.id))
    .limit(size);
  const ids = rows.map((row) => row.id);
  const keys = [...new Set(rows.flatMap((row) => (row.key === null ? [] : [row.key])))];
  const held =
    keys.length === 0
      ? []
      : await db
          .selectDistinct({ key: documents.storageKey })
          .from(documents)
          .where(and(inArray(documents.storageKey, keys), notInArray(documents.id, ids)));
  const kept = new Set(held.map((row) => row.key));
  const objects = new Map<string, number>();
  for (const row of rows) {
    if (row.key !== null && !kept.has(row.key)) {
      objects.set(row.key, Math.max(objects.get(row.key) ?? 0, row.bytes ?? 0));
    }
  }
  return { ids, objects };
}

async function deleteObjects(store: ObjectStore, keys: readonly string[]): Promise<void> {
  for (let start = 0; start < keys.length; start += OBJECT_CONCURRENCY) {
    await Promise.all(
      keys.slice(start, start + OBJECT_CONCURRENCY).map((key) => store.deleteObject(key)),
    );
  }
}

async function apply(db: Database, store: ObjectStore, size: number): Promise<void> {
  const totals = { rows: 0, objects: 0, bytes: 0 };
  for (;;) {
    const batch = await nextBatch(db, size);
    if (batch.ids.length === 0) {
      break;
    }
    // Files first: a row whose file is gone would be served as missing, a
    // file whose row is gone would be stranded for good.
    await deleteObjects(store, [...batch.objects.keys()]);
    await db.delete(documents).where(inArray(documents.id, [...batch.ids]));
    totals.rows += batch.ids.length;
    totals.objects += batch.objects.size;
    totals.bytes += [...batch.objects.values()].reduce((sum, bytes) => sum + bytes, 0);
    process.stderr.write(
      `deleted ${String(totals.rows)} rows, ${String(totals.objects)} files, ${(totals.bytes / 1024 ** 3).toFixed(2)} GB\n`,
    );
    await delay(PAUSE_MS);
  }
  // Outside any transaction: VACUUM cannot run inside one.
  for (const table of ['documents', 'document_texts', 'document_spans', 'notice_documents']) {
    await db.execute(sql`vacuum (analyze) ${sql.identifier(table)}`);
  }
  process.stdout.write(`${JSON.stringify({ applied: true, ...totals }, null, 2)}\n`);
}

async function main(args: readonly string[]): Promise<void> {
  const env = loadWorkerEnv();
  const batchArg = args.indexOf('--batch');
  const size = batchArg === -1 ? DEFAULT_BATCH : Number(args[batchArg + 1]);
  if (!Number.isInteger(size) || size < 1 || size > 5000) {
    throw new RangeError('--batch takes a whole number from 1 to 5000');
  }
  const handle = createDatabase({
    url: env.DATABASE_URL,
    maxConnections: 2,
    connectTimeoutSeconds: 60,
    applicationName: 'pintell-purge-project-documents',
  });
  try {
    if (args.includes('--apply')) {
      const store = ObjectStore.fromConfig({
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION,
        bucket: env.S3_BUCKET,
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
      });
      await apply(handle.db, store, size);
    } else {
      await dryRun(handle.db);
    }
  } finally {
    await handle.close();
  }
}

try {
  await main(process.argv.slice(2));
} catch (caught) {
  const failure = ensureError(caught);
  // A failed query's message lists every id of its batch: the first line says enough.
  const summary = (failure.message.split('\n')[0] ?? '').slice(0, 200);
  const cause = failure.cause instanceof Error ? `\ncaused by: ${failure.cause.message}` : '';
  process.stderr.write(`Project document purge failed: ${summary}${cause}\n`);
  process.exitCode = 1;
}
