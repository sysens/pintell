import {
  batched,
  type Embedder,
  type EmbeddingFailure,
  EmbeddingUnavailable,
  KEYWORD_ONLY_MODEL,
} from '@pintell/ai/embeddings';
import { ensureError } from '@pintell/contracts';
import { EMBEDDING_DIMENSIONS, type Executor } from '@pintell/db';

import {
  type ChunkIdFunction,
  type ChunkPayload,
  chunkRows,
  embeddingInputs,
  type IndexableChunk,
  validateChunks,
} from './rows.js';
import {
  decideIndexing,
  INDEX_ERROR_MAX_CHARS,
  INDEX_PIPELINE_VERSION,
  type IndexDecision,
  type IndexReason,
  type RecordedSource,
  type SourceIdentity,
  type SourceScope,
  sourceScopeOf,
} from './source.js';
import { stampAwardFlags, stampClassification } from './stamping.js';
import {
  deleteChunksFrom,
  type IndexedSourceRow,
  isWinnerName,
  noticePayloadQuery,
  recordedSourceQuery,
  recordSource,
  touchSource,
  upsertChunks,
} from './statements.js';

/** Rows per INSERT: 200 × 15 columns stays far below PostgreSQL's 65,535 bind parameters. */
export const WRITE_BATCH_ROWS = 200;

export interface ChunkIndexerOptions {
  /**
   * `chunkId` from `@pintell/documents/chunking`. Injected rather than imported:
   * this package does not depend on the documents package, and the worker that
   * owns both passes the one function, so ids never come from two namespaces.
   */
  chunkId: ChunkIdFunction;
  pipelineVersion?: number;
  writeBatchRows?: number;
  now?: () => Date;
}

export interface IndexSourceInput extends SourceIdentity {
  /** Set for an organization's private upload; its chunks are then visible to that organization only. */
  ownerOrganizationId?: string;
  /** `contentHash(canonicalText)` of exactly the text that was chunked. */
  contentHash: string;
  chunks: readonly IndexableChunk[];
  embedder: Embedder;
  /** Re-embed even when nothing is stale (an operator's "re-index"). */
  force?: boolean;
  signal?: AbortSignal;
}

export type IndexSourceResult =
  | { status: 'skipped'; reason: 'current' }
  | { status: 'indexed'; reason: IndexReason; chunkCount: number; removed: number }
  | { status: 'empty'; reason: IndexReason; removed: number }
  | {
      status: 'failed';
      reason: IndexReason;
      /** `not_configured` is a state of the deployment: a sweep should stop rather than fail every source. */
      failure: EmbeddingFailure;
      error: EmbeddingUnavailable;
      removed: number;
    };

/**
 * The write side of the index, one source at a time: skip what is current,
 * embed every passage in as few requests as the embedder allows (none for a
 * keyword-only embedder), then write
 * rows, remove the stale tail and record the outcome in one transaction, so a
 * reader never sees a source half-replaced.
 */
export class ChunkIndexer {
  private readonly pipelineVersion: number;
  private readonly writeBatchRows: number;
  private readonly now: () => Date;

  constructor(
    private readonly db: Executor,
    private readonly options: ChunkIndexerOptions,
  ) {
    this.pipelineVersion = options.pipelineVersion ?? INDEX_PIPELINE_VERSION;
    this.writeBatchRows = options.writeBatchRows ?? WRITE_BATCH_ROWS;
    this.now = options.now ?? (() => new Date());
  }

  async recorded(sourceKey: string): Promise<RecordedSource | null> {
    const [row] = await recordedSourceQuery(this.db, sourceKey);
    return row ?? null;
  }

  /**
   * The staleness check alone, so the worker can skip before parsing: most of
   * the cost of re-reading an unchanged archive is chunking PDFs to discover
   * that none of them changed.
   */
  async decide(input: {
    sourceKey: string;
    contentHash: string;
    embedModel: string;
    force?: boolean;
  }): Promise<IndexDecision> {
    const recorded = await this.recorded(input.sourceKey);
    return decideIndexing(
      recorded,
      {
        contentHash: input.contentHash,
        embedModel: input.embedModel,
        pipelineVersion: this.pipelineVersion,
      },
      input.force ?? false,
    );
  }

  async indexSource(input: IndexSourceInput): Promise<IndexSourceResult> {
    const scope = sourceScopeOf(input);
    if (input.ownerOrganizationId !== undefined && scope.kind !== 'document') {
      throw new RangeError('Only a document can be a private upload');
    }
    if (input.embedder.dimensions !== EMBEDDING_DIMENSIONS) {
      throw new RangeError(
        `The embedder produces ${String(input.embedder.dimensions)} dimensions; the index stores ${String(EMBEDDING_DIMENSIONS)}`,
      );
    }
    validateChunks(input.chunks);

    const recorded = await this.recorded(input.sourceKey);
    const decision = decideIndexing(
      recorded,
      {
        contentHash: input.contentHash,
        embedModel: input.embedder.model,
        pipelineVersion: this.pipelineVersion,
      },
      input.force ?? false,
    );
    if (!decision.index) {
      await this.confirmCurrent(input.sourceKey, scope);
      return { status: 'skipped', reason: 'current' };
    }
    const base = this.sourceRow(input, scope);

    if (input.chunks.length === 0) {
      const removed = await this.db.transaction(async (tx) => {
        const cleared = await deleteChunksFrom(tx, scope, 0);
        await recordSource(tx, {
          ...base,
          status: 'empty',
          chunkCount: 0,
          embedModel: input.embedder.model,
        });
        return cleared.length;
      });
      return { status: 'empty', reason: decision.reason, removed };
    }

    // A keyword-only source is written without vectors rather than failed:
    // keyword search needs only the passages.
    let vectors: number[][] | null = null;
    try {
      if (input.embedder.model !== KEYWORD_ONLY_MODEL) {
        vectors = await input.embedder.embedDocuments(embeddingInputs(input.chunks), {
          signal: input.signal,
        });
      }
    } catch (caught) {
      const error = ensureError(caught);
      if (!(error instanceof EmbeddingUnavailable)) {
        throw error;
      }
      const removed = await this.recordFailure(input, scope, base, recorded, error);
      return { status: 'failed', reason: decision.reason, failure: error.reason, error, removed };
    }

    const rows = chunkRows({
      sourceKey: input.sourceKey,
      sourceType: input.kind,
      scope,
      ownerOrganizationId: input.ownerOrganizationId ?? null,
      chunks: input.chunks,
      vectors,
      payload: await this.payloadFor(scope, input.ownerOrganizationId ?? null),
      chunkId: this.options.chunkId,
    });
    const removed = await this.db.transaction(async (tx) => {
      for (const batch of batched(rows, this.writeBatchRows)) {
        await upsertChunks(tx, batch);
      }
      const stale = await deleteChunksFrom(tx, scope, rows.length);
      await recordSource(tx, {
        ...base,
        status: 'indexed',
        chunkCount: rows.length,
        embedModel: input.embedder.model,
      });
      return stale.length;
    });
    return { status: 'indexed', reason: decision.reason, chunkCount: rows.length, removed };
  }

  /** Re-derives `is_award` after an award (re)parse; returns the chunk rows changed. */
  stampAwardFlags(noticeIds: readonly string[]): Promise<number> {
    return stampAwardFlags(this.db, noticeIds);
  }

  /** Copies a (re)classification onto chunks; returns the chunk rows changed. */
  stampClassification(noticeIds: readonly string[]): Promise<number> {
    return stampClassification(this.db, noticeIds);
  }

  private sourceRow(input: IndexSourceInput, scope: SourceScope): IndexedSourceRow {
    return {
      sourceKey: input.sourceKey,
      kind: input.kind,
      noticeId: scope.noticeId,
      documentId: scope.kind === 'document' ? scope.documentId : null,
      contentHash: input.contentHash,
      chunkCount: 0,
      status: 'indexed',
      embedModel: input.embedder.model,
      pipelineVersion: this.pipelineVersion,
      error: null,
      indexedAt: this.now(),
    };
  }

  private async payloadFor(scope: SourceScope, owner: string | null): Promise<ChunkPayload> {
    if (scope.noticeId === null) {
      return { isAward: false, category: null, subcategory: null };
    }
    const [row] = await noticePayloadQuery(this.db, scope.noticeId);
    if (row === undefined) {
      throw new RangeError(`Notice ${scope.noticeId} does not exist`);
    }
    // A private upload is never material for the public similar-awards panel.
    return {
      isAward: owner === null && isWinnerName(row.winner),
      category: row.category,
      subcategory: row.subcategory,
    };
  }

  /**
   * A failed source keeps its old chunks only when they are known to describe
   * exactly this content (same hash): then they are still true, merely from an
   * older model or pipeline. Otherwise they are removed — they cite text that
   * no longer exists — and the source is recorded failed, which the next
   * sweep retries.
   */
  private async recordFailure(
    input: IndexSourceInput,
    scope: SourceScope,
    base: IndexedSourceRow,
    recorded: RecordedSource | null,
    error: EmbeddingUnavailable,
  ): Promise<number> {
    const keep = recorded !== null && recorded.contentHash === input.contentHash;
    return this.db.transaction(async (tx) => {
      const removed = keep ? [] : await deleteChunksFrom(tx, scope, 0);
      await recordSource(tx, {
        ...base,
        status: 'failed',
        chunkCount: keep ? recorded.chunkCount : 0,
        embedModel: keep ? recorded.embedModel : input.embedder.model,
        pipelineVersion: keep ? recorded.pipelineVersion : this.pipelineVersion,
        error: `${error.reason}: ${error.message}`.slice(0, INDEX_ERROR_MAX_CHARS),
      });
      return removed.length;
    });
  }

  /**
   * A current source is re-stamped (a reclassification or a new award winner
   * changes filter columns without changing text) and marked checked.
   */
  private async confirmCurrent(sourceKey: string, scope: SourceScope): Promise<void> {
    if (scope.noticeId !== null) {
      await this.stampClassification([scope.noticeId]);
      await this.stampAwardFlags([scope.noticeId]);
    }
    await touchSource(this.db, sourceKey, this.now());
  }
}
