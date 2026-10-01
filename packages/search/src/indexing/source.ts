import { createHash } from 'node:crypto';

import type { ChunkSourceType, IndexStatus } from '@pintell/contracts';

/**
 * Bumped when chunking, the payload columns or the indexer's rules change:
 * every source is stale at once and the sweep re-indexes it, with no
 * migration deleting rows (legacy `PIPELINE_VERSION`).
 *
 * 1 — PostgreSQL rewrite: sentence chunks for notice bodies, structural chunks
 *     for uploads, line chunks with page geometry for PDFs.
 */
export const INDEX_PIPELINE_VERSION = 1;

/** Characters of an error kept on a failed source: enough to diagnose, bounded against a stack dump. */
export const INDEX_ERROR_MAX_CHARS = 2_000;

export function noticeSourceKey(noticeId: string): string {
  return `notice:${noticeId}`;
}

export function documentSourceKey(documentId: string): string {
  return `document:${documentId}`;
}

export interface SourceIdentity {
  /** `notice:<id>` or `document:<uuid>`. */
  sourceKey: string;
  kind: ChunkSourceType;
  noticeId?: string;
  documentId?: string;
}

/**
 * Which chunk rows belong to a source. A notice source owns the chunks of its
 * body (no document); a document source owns the chunks carrying its id,
 * whichever notice they are filed under.
 */
export type SourceScope =
  | { kind: 'notice'; noticeId: string }
  | { kind: 'document'; documentId: string; noticeId: string | null };

/**
 * Checks that the key names the row the chunks will reference, so a caller
 * cannot write one source's chunks under another's key — the deterministic ids
 * would then overwrite the wrong passages on the next run.
 */
export function sourceScopeOf(identity: SourceIdentity): SourceScope {
  if (identity.kind === 'document') {
    if (identity.documentId === undefined) {
      throw new RangeError('A document source needs its documentId');
    }
    if (identity.sourceKey !== documentSourceKey(identity.documentId)) {
      throw new RangeError(
        `Source key ${identity.sourceKey} does not name document ${identity.documentId}`,
      );
    }
    return {
      kind: 'document',
      documentId: identity.documentId,
      noticeId: identity.noticeId ?? null,
    };
  }
  if (identity.noticeId === undefined || identity.documentId !== undefined) {
    throw new RangeError(`A ${identity.kind} source needs a noticeId and no documentId`);
  }
  if (identity.sourceKey !== noticeSourceKey(identity.noticeId)) {
    throw new RangeError(
      `Source key ${identity.sourceKey} does not name notice ${identity.noticeId}`,
    );
  }
  return { kind: 'notice', noticeId: identity.noticeId };
}

/** SHA-256 of the exact canonical text that was chunked — what `indexed_sources.content_hash` holds. */
export function contentHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export interface RecordedSource {
  contentHash: string;
  status: IndexStatus;
  embedModel: string | null;
  pipelineVersion: number;
  chunkCount: number;
}

export interface IncomingSource {
  contentHash: string;
  embedModel: string;
  pipelineVersion: number;
}

export type IndexReason =
  'new' | 'forced' | 'retry_failed' | 'content_changed' | 'pipeline_changed' | 'model_changed';

export type IndexDecision =
  { index: true; reason: IndexReason } | { index: false; reason: 'current' };

/**
 * Whether a source must be embedded again. Stale means: new, failed last time
 * (a transient rate limit must not exile a document until somebody notices),
 * different content, an older pipeline, or another embedding model — vectors
 * from two models are not comparable, and a table holding both returns
 * nonsense for whichever half does not match the query. A source recorded
 * `empty` embedded nothing, so a model change alone does not make it stale.
 */
export function decideIndexing(
  recorded: RecordedSource | null,
  incoming: IncomingSource,
  force = false,
): IndexDecision {
  if (force) {
    return { index: true, reason: 'forced' };
  }
  if (recorded === null) {
    return { index: true, reason: 'new' };
  }
  if (recorded.status === 'failed') {
    return { index: true, reason: 'retry_failed' };
  }
  if (recorded.contentHash !== incoming.contentHash) {
    return { index: true, reason: 'content_changed' };
  }
  if (recorded.pipelineVersion !== incoming.pipelineVersion) {
    return { index: true, reason: 'pipeline_changed' };
  }
  if (recorded.status === 'indexed' && recorded.embedModel !== incoming.embedModel) {
    return { index: true, reason: 'model_changed' };
  }
  return { index: false, reason: 'current' };
}
