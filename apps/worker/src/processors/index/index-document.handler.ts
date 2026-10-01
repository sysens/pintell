import { buffer } from 'node:stream/consumers';

import { ObjectStore } from '@pintell/documents/storage';
import { canonical } from '@pintell/domain/text';
import type { JobPayload } from '@pintell/jobs';
import { contentHash, documentSourceKey } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { type ChunkPlan, chunkDocument } from './document-chunking.js';
import {
  CHUNK_INDEXER,
  EMBEDDING,
  type EmbeddingSetup,
  type SourceIndexer,
} from './index-config.js';
import { indexResultSummary } from './index-results.js';
import { type IndexableDocument, IndexStore } from './index-store.js';

const NOT_CHUNKED: ChunkPlan = { chunks: [], chunker: 'sentences', fallback: null };

/**
 * Embeds one document (L-34). A mirrored document is public and filed under
 * the first notice that linked it; an organization's upload carries its
 * owner, so its passages are retrievable by that organization alone (R6).
 *
 * The staleness check runs before any chunking — most of the cost of
 * re-reading an unchanged archive is re-cutting PDFs to learn nothing
 * changed. Uploads are user-initiated and quota-governed, so only mirrored
 * documents wait for INDEXING_ENABLED.
 */
@Injectable()
export class IndexDocumentHandler {
  constructor(
    private readonly store: IndexStore,
    @Inject(ObjectStore) private readonly objects: Pick<ObjectStore, 'getObjectStream'>,
    @Inject(CHUNK_INDEXER) private readonly indexer: SourceIndexer,
    @Inject(EMBEDDING) private readonly embedding: EmbeddingSetup,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'index-document'>, context: JobContext): Promise<JobResult> {
    const document = await this.store.document(payload.documentId);
    if (document === null) {
      return { skipped: 'missing' };
    }
    // Public documents (mirrored or captured) follow the indexing switch; an
    // organization's upload is indexed on request.
    if (document.origin !== 'uploaded' && !this.settings.features.indexing) {
      return { skipped: 'indexing_disabled' };
    }
    const { embedder } = this.embedding;
    const text = canonical(document.text);
    const sourceKey = documentSourceKey(document.id);
    const hash = contentHash(text);
    const decision = await this.indexer.decide({
      sourceKey,
      contentHash: hash,
      embedModel: embedder.model,
    });
    const plan = decision.index
      ? await chunkDocument({
          document,
          canonicalText: text,
          spans: () => this.store.spans(document.id),
          bytes: () => this.#bytes(document),
        })
      : NOT_CHUNKED;
    if (plan.fallback !== null) {
      context.log.info(
        { documentId: document.id, chunker: plan.chunker, fallback: plan.fallback },
        'document chunked by sentences',
      );
    }
    const owner = document.origin === 'uploaded' ? document.ownerOrganizationId : null;
    const result = await this.indexer.indexSource({
      sourceKey,
      kind: 'document',
      documentId: document.id,
      noticeId: document.noticeId ?? undefined,
      ownerOrganizationId: owner ?? undefined,
      contentHash: hash,
      chunks: plan.chunks,
      embedder,
      signal: context.signal,
    });
    if (result.status === 'failed') {
      context.log.warn(
        { documentId: document.id, failure: result.failure, err: result.error },
        'document not indexed',
      );
    }
    return {
      ...indexResultSummary(result),
      chunker: decision.index ? plan.chunker : null,
      fallback: plan.fallback,
      private: owner !== null,
    };
  }

  /** The upload's original bytes; bounded by the upload size limit the API signed. */
  async #bytes(document: IndexableDocument): Promise<Uint8Array | null> {
    if (document.storageKey === null) {
      return null;
    }
    const object = await this.objects.getObjectStream(document.storageKey);
    return object === null ? null : new Uint8Array(await buffer(object.body));
  }
}
