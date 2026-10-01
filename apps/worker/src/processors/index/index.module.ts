import type { Database } from '@pintell/db';
import { chunkId } from '@pintell/documents/chunking';
import { ChunkIndexer, SimilarAwards, VectorCapabilityProbe } from '@pintell/search';
import { Injectable, Module } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import {
  type BoundHandler,
  type QueueProcessor,
  queueProcessor,
  queueProcessorToken,
} from '../../runtime/handler.js';
import { FollowUpQueue } from '../extract/follow-ups.js';
import {
  CHUNK_INDEXER,
  EMBEDDING,
  embeddingSetup,
  type NeighbourFinder,
  SIMILAR_AWARDS,
  type SourceIndexer,
} from './index-config.js';
import { IndexDocumentHandler } from './index-document.handler.js';
import { IndexNoticeHandler } from './index-notice.handler.js';
import { IndexPendingHandler } from './index-pending.handler.js';
import { RecomputeNeighboursHandler, ReindexScopeHandler } from './index-scope.handler.js';
import { DrizzleIndexScopeStore, IndexScopeStore } from './index-scope-store.js';
import { DrizzleIndexStore, IndexStore } from './index-store.js';
import { ComputeNeighboursHandler, WarmVectorIndexesHandler } from './neighbours.handler.js';

@Injectable()
export class IndexProcessor implements QueueProcessor {
  readonly queue = 'index';
  readonly handlers: ReadonlyMap<string, BoundHandler>;

  constructor(
    notice: IndexNoticeHandler,
    document: IndexDocumentHandler,
    neighbours: ComputeNeighboursHandler,
    pending: IndexPendingHandler,
    warm: WarmVectorIndexesHandler,
    reindex: ReindexScopeHandler,
    bulkNeighbours: RecomputeNeighboursHandler,
  ) {
    this.handlers = queueProcessor('index', {
      'index-notice': (payload, context) => notice.handle(payload, context),
      'index-document': (payload, context) => document.handle(payload, context),
      'compute-neighbours': (payload) => neighbours.handle(payload),
      'index-pending': (payload, context) => pending.handle(payload, context),
      'warm-vector-indexes': () => warm.handle(),
      'reindex-scope': (payload, context) => reindex.handle(payload, context),
      'recompute-neighbours': (payload, context) => bulkNeighbours.handle(payload, context),
    }).handlers;
  }
}

/**
 * Embeddings and neighbours — the AI pipeline's `index` queue (L-34, L-39):
 * notice and document indexing over @pintell/search, similar-award
 * neighbours, the sweep, the operator's re-index and bulk-neighbour walks and
 * the HNSW warm-up.
 */
@Module({
  providers: [
    { provide: IndexStore, useClass: DrizzleIndexStore },
    { provide: IndexScopeStore, useClass: DrizzleIndexScopeStore },
    // One per process: the pgvector version is read once and shared.
    {
      provide: VectorCapabilityProbe,
      useFactory: (db: Database) => new VectorCapabilityProbe(db),
      inject: [DATABASE],
    },
    // One per process, so its texts-per-minute pacing holds across concurrent jobs.
    { provide: EMBEDDING, useFactory: () => embeddingSetup() },
    {
      provide: CHUNK_INDEXER,
      useFactory: (db: Database, clock: Clock): SourceIndexer =>
        new ChunkIndexer(db, { chunkId, now: () => clock.now() }),
      inject: [DATABASE, Clock],
    },
    {
      provide: SIMILAR_AWARDS,
      useFactory: (db: Database, probe: VectorCapabilityProbe, clock: Clock): NeighbourFinder =>
        new SimilarAwards(db, { capabilities: probe, now: () => clock.now() }),
      inject: [DATABASE, VectorCapabilityProbe, Clock],
    },
    FollowUpQueue,
    IndexNoticeHandler,
    IndexDocumentHandler,
    ComputeNeighboursHandler,
    IndexPendingHandler,
    WarmVectorIndexesHandler,
    ReindexScopeHandler,
    RecomputeNeighboursHandler,
    IndexProcessor,
    { provide: queueProcessorToken('index'), useExisting: IndexProcessor },
  ],
})
export class IndexModule {}
