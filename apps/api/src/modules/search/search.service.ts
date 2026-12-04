import { Injectable } from '@nestjs/common';
import type { SearchBody, SearchResponse, SearchSource } from '@pintell/contracts';
import { SourceCandidate } from '@pintell/domain/compliance';
import { embedQuery, Retriever, type RetrievalFailure, toSearchResult } from '@pintell/search';
import { InjectPinoLogger } from 'nestjs-pino';

import { notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { isUuid } from '../member/active-organization.js';
import { ModelRuntime } from '../models/model-runtime.js';
import {
  type ChunkRow,
  SearchSourceRepository,
  type SourceText,
} from './search-source.repository.js';

/** Degraded retrieval is reported to the reader; the cause goes to the log, never swallowed. */
export function logRetrievalFailures(
  logger: LogSink,
  failures: readonly RetrievalFailure[],
  context: object,
): void {
  for (const failure of failures) {
    logger.warn({ ...context, stage: failure.stage, err: failure.error }, 'retrieval stage failed');
  }
}

/**
 * `POST /v1/search` and `GET /v1/search/source` (L-35, L-60). Search is hybrid
 * (dense + lexical + reference probe) over what the reader may see: public
 * chunks and their own organization's private uploads.
 */
@Injectable()
export class SearchService {
  constructor(
    private readonly retriever: Retriever,
    private readonly runtime: ModelRuntime,
    private readonly sources: SearchSourceRepository,
    @InjectPinoLogger(SearchService.name) private readonly logger: LogSink,
  ) {}

  async search(organizationId: string, body: SearchBody): Promise<SearchResponse> {
    const queryEmbedding = await embedQuery(this.runtime.embedder, body.query);
    if (!queryEmbedding.ok && queryEmbedding.error !== null) {
      this.logger.warn(
        { err: queryEmbedding.error },
        'query embedding failed; searching lexically',
      );
    }
    // Without a query vector, Claude words the query as the English index would.
    const terms = this.runtime.searchTerms;
    const alternatives = queryEmbedding.ok || terms === null ? [] : await terms(body.query);
    const response = await this.retriever.search({
      query: body.query,
      queryEmbedding,
      alternatives,
      filters: {
        organizationId,
        ...(body.noticeId === undefined ? {} : { noticeId: body.noticeId }),
        ...(body.category === undefined ? {} : { category: body.category }),
        ...(body.subcategory === undefined ? {} : { subcategory: body.subcategory }),
        ...(body.sourceType === undefined ? {} : { sourceTypes: [body.sourceType] }),
      },
      limit: body.limit,
    });
    logRetrievalFailures(this.logger, response.failures, { organizationId });
    return {
      results: response.hits.map(toSearchResult),
      retrieval: response.mode,
      degradedReason: response.degradedReason,
      tookMs: response.tookMs,
    };
  }

  async source(organizationId: string, chunkId: string): Promise<SearchSource> {
    const chunk = isUuid(chunkId) ? await this.sources.chunk(chunkId, organizationId) : null;
    if (chunk === null) {
      throw notFound();
    }
    const text = await this.sourceText(chunk, organizationId);
    if (text === null) {
      throw notFound();
    }
    // The same canonical string the viewer and the chunker index into.
    const candidate = new SourceCandidate({
      kind: chunk.documentId === null ? 'notice_body' : 'document',
      documentId: chunk.documentId,
      isPdf: false,
      text: text.text,
      html: text.html,
    });
    const length = candidate.text.length;
    const start = Math.min(chunk.charStart, length);
    return {
      chunkId: chunk.id,
      sourceType: chunk.sourceType,
      noticeId: chunk.noticeId,
      documentId: chunk.documentId,
      title: text.title ?? chunk.noticeId ?? '',
      text: candidate.text,
      blocks: candidate.blocks.map((block) => ({
        tag: block.tag,
        start: block.start,
        end: block.end,
      })),
      highlight: { start, end: Math.max(start, Math.min(chunk.charEnd, length)) },
    };
  }

  private sourceText(chunk: ChunkRow, organizationId: string): Promise<SourceText | null> {
    if (chunk.documentId !== null) {
      return this.sources.documentText(chunk.documentId, organizationId);
    }
    return chunk.noticeId === null
      ? Promise.resolve(null)
      : this.sources.noticeBody(chunk.noticeId);
  }
}
