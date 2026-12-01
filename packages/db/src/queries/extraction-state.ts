import {
  EXTRACTION_LAYERS,
  type ExtractionLayer,
  type ExtractionRunStatus,
} from '@pintell/contracts';
import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm';

import type { Executor } from '../client.js';
import { extractionRuns } from '../schema/compliance-runs.js';
import { documents, noticeDocuments } from '../schema/documents.js';

/**
 * The two inputs of "has this tender been read?" (`pendingDecision`), read the
 * same way by the worker that reads tenders and the API that offers the read,
 * so the page never shows a request as queued that the worker then skips.
 */

export interface StoredExtractionRun {
  readonly noticeId: string;
  readonly layers: readonly ExtractionLayer[];
  readonly status: ExtractionRunStatus;
  readonly createdAt: Date;
  /** Layers of the run that reported an error (`stats.layers[].error`): read again later. */
  readonly failedLayers: readonly ExtractionLayer[];
}

function isLayer(value: string): value is ExtractionLayer {
  return (EXTRACTION_LAYERS as readonly string[]).includes(value);
}

/** The run's layers that reported an error, as the worker writes them into `stats`. */
export const failedLayersColumn = sql<
  string[] | null
>`jsonb_path_query_array(${extractionRuns.stats}, '$.layers[*] ? (@.error != null).layer')`;

/** `failedLayersColumn` read back: anything not a layer name is ignored. */
export function failedLayers(raw: readonly string[] | null): ExtractionLayer[] {
  return (raw ?? []).filter(isLayer);
}

/**
 * The run's layers that were cut off rather than tried (`stats.interruptedLayers`):
 * by the worker's shutdown, or by a spend ceiling met mid-pass.
 */
const interruptedLayersColumn = sql<
  string[] | null
>`jsonb_path_query_array(${extractionRuns.stats}, '$.interruptedLayers[*]')`;

/**
 * Failure reasons that are the model account's, not the tender's: no balance,
 * a revoked key, a key without access. A layer refused for one of these was
 * never tried on the tender, and every notice is refused the same way until
 * the account is put right.
 */
export const ACCOUNT_REFUSALS = [
  'payment_required',
  'authentication',
  'permission_denied',
] as const;

/** A layer's or run's error as the worker writes it: the reason, a colon, the detail. */
const ACCOUNT_REFUSAL = new RegExp(`(?:^|: )(?:${ACCOUNT_REFUSALS.join('|')}): `);

/** Whether a run's or layer's error says the account was refused (`L2: payment_required: 402 …`). */
export function isAccountRefusal(error: string | null): boolean {
  return error !== null && ACCOUNT_REFUSAL.test(error);
}

/**
 * The run's layers the account was refused at (`stats.layers[].error` starting
 * with an `ACCOUNT_REFUSALS` reason). Counted like an interruption: from
 * 2026-11-24 to 2026-12-01 the model gateway answered every request "402
 * insufficient balance", each hourly sweep wrote a failed run, and three of
 * them left a notice `exhausted` (about 60 open tenders, never read again).
 */
const refusedLayersColumn = sql<string[] | null>`(
  select coalesce(jsonb_agg(entry ->> 'layer'), '[]'::jsonb)
  from jsonb_array_elements(
    case when jsonb_typeof(${extractionRuns.stats} -> 'layers') = 'array'
      then ${extractionRuns.stats} -> 'layers' else '[]'::jsonb end
  ) as entry
  where entry ->> 'error' ~ ${`^(${ACCOUNT_REFUSALS.join('|')}): `}
)`;

/**
 * A run as the read history counts it. A layer that was cut off is neither
 * read nor tried — the shutdown, the ceiling or a refused account stopped it,
 * not the tender — so it never brings a notice closer to `exhausted`; a run with nothing else
 * drops out of the history entirely. What its other layers read still
 * counts, and when the cut was the run's only trouble those layers count as
 * cleanly read (a rule pass that found nothing is not a failed one).
 */
export function countedRun(
  run: StoredExtractionRun,
  interrupted: readonly ExtractionLayer[],
): StoredExtractionRun | null {
  if (interrupted.length === 0) {
    return run;
  }
  const layers = run.layers.filter((layer) => !interrupted.includes(layer));
  if (layers.length === 0) {
    return null;
  }
  const failed = run.failedLayers.filter((layer) => !interrupted.includes(layer));
  const troubled = run.status === 'failed' || run.status === 'degraded';
  return {
    ...run,
    layers,
    failedLayers: failed,
    status: troubled && failed.length === 0 ? 'ok' : run.status,
  };
}

/** Public extraction runs of the notices, any status; uploads and summary calls are not reads. */
export async function publicExtractionRuns(
  db: Executor,
  noticeIds: readonly string[],
): Promise<StoredExtractionRun[]> {
  if (noticeIds.length === 0) {
    return [];
  }
  const rows = await db
    .select({
      noticeId: extractionRuns.noticeId,
      layers: extractionRuns.layers,
      status: extractionRuns.status,
      createdAt: extractionRuns.createdAt,
      failed: failedLayersColumn,
      interrupted: interruptedLayersColumn,
      refused: refusedLayersColumn,
    })
    .from(extractionRuns)
    .where(
      and(
        inArray(extractionRuns.noticeId, [...noticeIds]),
        isNull(extractionRuns.ownerOrganizationId),
        eq(extractionRuns.purpose, 'extraction'),
      ),
    );
  return rows.flatMap(({ failed, interrupted, refused, ...run }) => {
    const counted = countedRun({ ...run, failedLayers: failedLayers(failed) }, [
      ...new Set([...failedLayers(interrupted), ...failedLayers(refused)]),
    ]);
    return counted === null ? [] : [counted];
  });
}

/**
 * When each notice's newest usable public document reached it: fetched, with
 * at least `minChars` of text (the harvester's own verdict), at the later of
 * its fetch and its link to the notice. A file fetched long ago and linked
 * today (an ECEPP file captured before the mirror unlinked it, a document two
 * notices share) is new to this notice. Notices without one are absent.
 */
export async function latestUsableDocumentArrivals(
  db: Executor,
  noticeIds: readonly string[],
  minChars: number,
): Promise<Map<string, Date>> {
  if (noticeIds.length === 0) {
    return new Map();
  }
  const rows = await db
    .select({
      noticeId: noticeDocuments.noticeId,
      // A raw aggregate comes back as the driver's text: parsed, as a column's would be.
      arrivedAt:
        sql<Date | null>`max(greatest(${documents.fetchedAt}, ${noticeDocuments.discoveredAt}))`.mapWith(
          (value: string | Date | null): Date | null => (value === null ? null : new Date(value)),
        ),
    })
    .from(noticeDocuments)
    .innerJoin(documents, eq(documents.id, noticeDocuments.documentId))
    .where(
      and(
        inArray(noticeDocuments.noticeId, [...noticeIds]),
        isNull(documents.ownerOrganizationId),
        eq(documents.status, 'fetched'),
        gte(documents.textChars, minChars),
      ),
    )
    .groupBy(noticeDocuments.noticeId);
  const arrived = new Map<string, Date>();
  for (const row of rows) {
    if (row.arrivedAt !== null) {
      arrived.set(row.noticeId, row.arrivedAt);
    }
  }
  return arrived;
}
