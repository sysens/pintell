import { Readable } from 'node:stream';

import type { Embedder } from '@pintell/ai/embeddings';
import type { ObjectStore, ObjectStream } from '@pintell/documents/storage';
import type { PdfSpan } from '@pintell/documents/extract';
import type {
  ComputeOutcome,
  IndexDecision,
  IndexSourceInput,
  IndexSourceResult,
  PendingSources,
  WarmedIndex,
} from '@pintell/search';

import type { EmbeddingSetup, NeighbourFinder, SourceIndexer } from '../index-config.js';
import {
  type IndexableDocument,
  type IndexableNotice,
  IndexStore,
  type StaleNeighbourQuery,
} from '../index-store.js';

/** Test doubles for the index processors. No database, no embedding provider. */

export const fakeEmbedder: Embedder = {
  model: 'test-embedding-001',
  dimensions: 768,
  embedDocuments: (texts) => Promise.resolve(texts.map(() => new Array<number>(768).fill(0))),
  embedQuery: () => Promise.resolve(new Array<number>(768).fill(0)),
};

export function embedding(configured = true): EmbeddingSetup {
  return { embedder: fakeEmbedder, configured };
}

/** Records every call; answers `decide` and `indexSource` from what the test sets. */
export class RecordingIndexer implements SourceIndexer {
  readonly decided: { sourceKey: string; contentHash: string; embedModel: string }[] = [];
  readonly indexed: IndexSourceInput[] = [];
  readonly classified: string[][] = [];
  readonly awardFlags: string[][] = [];
  decision: IndexDecision = { index: true, reason: 'new' };
  result: (input: IndexSourceInput) => IndexSourceResult = (input) =>
    input.chunks.length === 0 && !this.decision.index
      ? { status: 'skipped', reason: 'current' }
      : { status: 'indexed', reason: 'new', chunkCount: input.chunks.length, removed: 0 };

  decide(input: {
    sourceKey: string;
    contentHash: string;
    embedModel: string;
  }): Promise<IndexDecision> {
    this.decided.push(input);
    return Promise.resolve(this.decision);
  }

  indexSource(input: IndexSourceInput): Promise<IndexSourceResult> {
    this.indexed.push(input);
    return Promise.resolve(this.result(input));
  }

  stampClassification(noticeIds: readonly string[]): Promise<number> {
    this.classified.push([...noticeIds]);
    return Promise.resolve(noticeIds.length);
  }

  stampAwardFlags(noticeIds: readonly string[]): Promise<number> {
    this.awardFlags.push([...noticeIds]);
    return Promise.resolve(noticeIds.length);
  }
}

export class RecordingNeighbours implements NeighbourFinder {
  readonly computed: string[] = [];
  pending: string[] = [];
  outcome: ComputeOutcome = { status: 'computed', neighbours: 4, passages: [] };

  compute(noticeId: string): Promise<ComputeOutcome> {
    this.computed.push(noticeId);
    return Promise.resolve(this.outcome);
  }

  pendingNotices(options: { limit: number }): Promise<string[]> {
    return Promise.resolve(this.pending.slice(0, options.limit));
  }
}

export class MemoryIndexStore extends IndexStore {
  readonly notices = new Map<string, IndexableNotice>();
  readonly documents = new Map<string, IndexableDocument>();
  readonly spanRows = new Map<string, PdfSpan[]>();
  pending: PendingSources = { noticeIds: [], documentIds: [] };
  stale: string[] = [];
  readonly staleQueries: StaleNeighbourQuery[] = [];
  warmed: WarmedIndex[] = ['chunks_embedding_hnsw_idx'];

  notice(noticeId: string): Promise<IndexableNotice | null> {
    return Promise.resolve(this.notices.get(noticeId) ?? null);
  }

  document(documentId: string): Promise<IndexableDocument | null> {
    return Promise.resolve(this.documents.get(documentId) ?? null);
  }

  spans(documentId: string): Promise<PdfSpan[]> {
    return Promise.resolve(this.spanRows.get(documentId) ?? []);
  }

  pendingSources(options: { embedModel: string; limit: number }): Promise<PendingSources> {
    return Promise.resolve({
      noticeIds: this.pending.noticeIds.slice(0, options.limit),
      documentIds: this.pending.documentIds.slice(0, options.limit),
    });
  }

  staleOpenNeighbours(query: StaleNeighbourQuery): Promise<string[]> {
    this.staleQueries.push(query);
    return Promise.resolve(this.stale.slice(0, query.limit));
  }

  warm(): Promise<WarmedIndex[]> {
    return Promise.resolve(this.warmed);
  }
}

/** An object store holding at most one object per key, as the upload path reads it. */
export function objectStore(
  objects: ReadonlyMap<string, Uint8Array>,
): Pick<ObjectStore, 'getObjectStream'> {
  return {
    getObjectStream: (key: string): Promise<ObjectStream | null> => {
      const bytes = objects.get(key);
      return Promise.resolve(
        bytes === undefined
          ? null
          : {
              body: Readable.from([Buffer.from(bytes)]),
              size: bytes.byteLength,
              contentType: null,
            },
      );
    },
  };
}
