import { setTimeout as delay } from 'node:timers/promises';

import {
  ensureError,
  jsonObjectSchema,
  type JsonValue,
  SYNCED_SOURCES,
  type SyncedSource,
} from '@pintell/contracts';
import { createDatabase, type Database, inheritProjectSectors } from '@pintell/db';
import { notices } from '@pintell/db/schema';
import { STORED_NOTICE_REMAPPERS, type StoredNoticeRemapper } from '@pintell/sources';
import { and, asc, eq, gt, isNotNull, sql } from 'drizzle-orm';

import { loadWorkerEnv } from '../config/env.js';
import { opportunityDetails } from '../processors/ingest/notice-row.js';

/**
 * `node --env-file=.env apps/worker/dist/scripts/backfill-opportunity.js`
 * — the one-off after a release that changes how a bank's records map to the
 * opportunity model. Nothing is fetched: every stored notice of a source
 * whose adapter declares a re-mapper (`STORED_NOTICE_REMAPPERS`) is mapped
 * again from its own raw payload, and its kind and structured facts are
 * replaced where they changed; then every notice naming no sector of its
 * own takes its project's. Running it twice changes nothing.
 *
 * `[source] [afterId]` narrow a run to one source, resuming after a notice id
 * (each batch logs the last id it wrote), for a database too slow to finish in one go.
 */

const BATCH = 100;
/** A pause between batches, so the live database keeps serving the API and the worker. */
const PAUSE_MS = 250;

/** Object keys in one order: PostgreSQL returns jsonb keys in its own. */
function sortKeys(_key: string, value: JsonValue): JsonValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).sort(([left], [right]) => left.localeCompare(right)),
  );
}

const sameJson = <Value>(left: Value, right: Value): boolean =>
  JSON.stringify(left, sortKeys) === JSON.stringify(right, sortKeys);

interface SourceTally {
  read: number;
  changed: number;
  /** Correspondence roles the new mapping no longer states. */
  rolesCleared: number;
}

async function remapSource(
  db: Database,
  source: SyncedSource,
  remap: StoredNoticeRemapper,
  from: string,
): Promise<SourceTally> {
  const tally: SourceTally = { read: 0, changed: 0, rolesCleared: 0 };
  let after = from;
  for (;;) {
    const rows = await db
      .select({
        id: notices.id,
        raw: sql<string>`${notices.rawPayload}::text`,
        kind: notices.opportunityKind,
        opportunity: notices.opportunity,
      })
      .from(notices)
      .where(and(eq(notices.source, source), isNotNull(notices.rawPayload), gt(notices.id, after)))
      .orderBy(asc(notices.id))
      .limit(BATCH);
    for (const row of rows) {
      const raw = jsonObjectSchema.safeParse(JSON.parse(row.raw));
      const notice = raw.success ? remap(raw.data) : null;
      if (notice === null) {
        continue;
      }
      const opportunity = opportunityDetails(notice.opportunity.details);
      if (notice.opportunity.kind === row.kind && sameJson(opportunity, row.opportunity)) {
        continue;
      }
      await db
        .update(notices)
        .set({ opportunityKind: notice.opportunity.kind, opportunity })
        .where(eq(notices.id, row.id));
      tally.changed += 1;
      const before = row.opportunity?.submission.contact?.role ?? null;
      if (before !== null && (opportunity?.submission.contact?.role ?? null) === null) {
        tally.rolesCleared += 1;
      }
    }
    tally.read += rows.length;
    const last = rows.at(-1);
    if (last === undefined) {
      return tally;
    }
    after = last.id;
    process.stderr.write(`${source}: through ${after}, ${String(tally.changed)} changed\n`);
    await delay(PAUSE_MS);
  }
}

async function main(): Promise<void> {
  const env = loadWorkerEnv();
  const handle = createDatabase({
    url: env.DATABASE_URL,
    maxConnections: 2,
    applicationName: 'pintell-opportunity-backfill',
  });
  try {
    const sources: Partial<Record<SyncedSource, SourceTally>> = {};
    const [only, from = ''] = process.argv.slice(2);
    for (const source of SYNCED_SOURCES.filter((name) => only === undefined || name === only)) {
      const remap = STORED_NOTICE_REMAPPERS[source];
      if (remap !== null) {
        sources[source] = await remapSource(handle.db, source, remap, from);
      }
    }
    const sectorsInherited = await inheritProjectSectors(handle.db, 'all');
    process.stdout.write(`${JSON.stringify({ sources, sectorsInherited }, null, 2)}\n`);
  } finally {
    await handle.close();
  }
}

try {
  await main();
} catch (caught) {
  const failure = ensureError(caught);
  const cause = failure.cause instanceof Error ? `\ncaused by: ${failure.cause.message}` : '';
  process.stderr.write(
    `Opportunity backfill failed: ${failure.stack ?? failure.message}${cause}\n`,
  );
  process.exitCode = 1;
}
