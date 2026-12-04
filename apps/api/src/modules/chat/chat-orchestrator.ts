import { Injectable } from '@nestjs/common';
import { type ChatRecord, radarRecord, retrievalQuery, selectPassages } from '@pintell/ai/chat';
import {
  type ChatAnswer,
  type ChatSource,
  type ChatStreamEvent,
  type ChatUnansweredReason,
  ensureError,
} from '@pintell/contracts';
import {
  type AnswerScope,
  embedQuery,
  RecordSources,
  rerankCandidates,
  Retriever,
  toChatSource,
} from '@pintell/search';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { RadarService } from '../radar/radar.service.js';
import { logRetrievalFailures } from '../search/search.service.js';
import { ChatMemory, type FinishedAnswer, NO_USAGE } from './chat-memory.service.js';
import {
  isAborted,
  PASSAGES_SHOWN,
  type PreparedTurn,
  RETRIEVAL_LIMIT,
  stage,
  turnFailure,
} from './chat-turn.js';
import { recordSource } from './chat-view.js';
import { ChatWriter, closeHold, type Progress } from './chat-writer.js';

/** An answer stored without a model call: nothing found, or passages nobody could write from. */
function unwritten(
  base: Pick<FinishedAnswer, 'retrieval' | 'degradedReason'>,
  sources: readonly ChatSource[],
  unanswered: ChatUnansweredReason | null,
): FinishedAnswer {
  return {
    ...base,
    claims: [],
    sources,
    unsupported: 0,
    unanswered,
    model: null,
    routeTier: null,
    cacheTier: null,
    usage: NO_USAGE,
  };
}

/**
 * One chat turn, as SSE events (L-36..L-38), in the search package's order:
 * embed the question once (a short follow-up joined to the question before
 * it) → answer cache (standalone questions only) → hybrid retrieval scoped to
 * the notice, the sector and the reader's organization → selection → rerank →
 * live records after the passages → one model call streamed claim by claim →
 * persist → cache. Stages are reported as they happen; every failure after
 * the first byte is an in-band `error` event.
 *
 * Quota: nothing is held until a model call is certain, so a cache hit, an
 * empty retrieval or a deployment without a model never touches the
 * allowance — an organization past its quota still gets cached answers.
 */
@Injectable()
export class ChatOrchestrator {
  constructor(
    private readonly runtime: ModelRuntime,
    private readonly retriever: Retriever,
    private readonly records: RecordSources,
    private readonly radar: RadarService,
    private readonly memory: ChatMemory,
    private readonly writer: ChatWriter,
    @InjectPinoLogger(ChatOrchestrator.name) private readonly logger: LogSink,
  ) {}

  async *run(
    turn: PreparedTurn,
    signal: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent, void, undefined> {
    const progress: Progress = { hold: null, modelStarted: false, streamedChars: 0 };
    try {
      yield* this.answer(turn, signal, progress);
    } finally {
      // Reached on every exit, including the reader going away mid-stream.
      await closeHold(progress, turn.promptTokens);
    }
  }

  /**
   * The same turn for `POST /v1/chat`: run to its terminal event. Refusals
   * thrown on the way (quota, a deleted conversation) keep their status; an
   * in-band failure becomes the matching HTTP error.
   */
  async complete(turn: PreparedTurn, signal: AbortSignal): Promise<ChatAnswer> {
    for await (const event of this.run(turn, signal)) {
      if (event.event === 'answer') {
        return event.data;
      }
      if (event.event === 'error') {
        throw turnFailure(event.data);
      }
    }
    throw new AppError('service_unavailable', 503, 'The answer was interrupted.', {
      retryAfterSeconds: 5,
    });
  }

  private async *answer(
    turn: PreparedTurn,
    signal: AbortSignal,
    progress: Progress,
  ): AsyncGenerator<ChatStreamEvent, void, undefined> {
    const { question, locale } = turn.body;
    const category = turn.body.category ?? null;
    const scope: AnswerScope = { locale, noticeId: turn.noticeId, category };
    const query = retrievalQuery(question, turn.history);
    yield stage('retrieving');
    const embedding = await embedQuery(this.runtime.embedder, query, { signal });
    if (!embedding.ok && embedding.error !== null) {
      this.logger.warn({ err: embedding.error }, 'question embedding failed; retrieval degrades');
    }
    if (turn.history.length === 0) {
      const cached = await this.memory.lookup(question, scope, embedding);
      if (cached !== null) {
        yield* this.memory.replay(turn, cached);
        return;
      }
    }

    // Without a question vector, Claude words the question as the English index would.
    const terms = this.runtime.searchTerms;
    const alternatives = embedding.ok || terms === null ? [] : await terms(query, signal);
    const retrieved = await this.retriever.search({
      query,
      queryEmbedding: embedding,
      alternatives,
      filters: {
        organizationId: turn.organizationId,
        ...(turn.noticeId === null ? {} : { noticeId: turn.noticeId }),
        ...(category === null ? {} : { category }),
      },
      limit: RETRIEVAL_LIMIT,
      preferOpen: turn.noticeId === null,
    });
    logRetrievalFailures(this.logger, retrieved.failures, { organizationId: turn.organizationId });
    if (retrieved.degradedReason !== null) {
      yield stage('degraded', { reason: retrieved.degradedReason });
    }
    const selected = selectPassages(retrieved.hits, {
      limit: PASSAGES_SHOWN,
      scopedToNotice: turn.noticeId !== null,
    });
    const reranker = this.runtime.reranker;
    const reranked = await rerankCandidates(reranker, query, selected, {
      signal,
      topN: this.runtime.config.rerank.topN,
    });
    if (reranked.error !== null && !isAborted(signal)) {
      this.logger.warn(
        { err: reranked.error, reranker: reranker?.name },
        'rerank failed; retrieval order kept',
      );
    }
    const passages = reranked.items;
    const [live, radar] = await Promise.all([
      this.records.forChat({
        noticeId: turn.noticeId,
        ...(category === null ? {} : { category }),
      }),
      this.radarRecord(turn.noticeId),
    ]);
    for (const error of live.errors) {
      this.logger.warn({ err: error }, 'chat record lookup failed; answering without it');
    }
    const records = radar === null ? live.records : [...live.records, radar];
    const sources = [
      ...passages.map((hit, index) => toChatSource(hit, index)),
      ...records.map((record, index) => recordSource(record, passages.length + index)),
    ];
    yield stage('reading', { sources: passages.length });
    const base = { retrieval: retrieved.mode, degradedReason: retrieved.degradedReason };

    if (sources.length === 0) {
      // Nothing to answer from: no model call, so nothing can be invented.
      yield stage('empty');
      yield await this.memory.finish(turn, unwritten(base, [], null));
      return;
    }
    if (turn.client === null) {
      // Legacy `model_unavailable`: the passages are still the reader's best lead.
      yield { event: 'sources', data: { sources } };
      yield await this.memory.finish(turn, unwritten(base, sources, 'model_unavailable'));
      return;
    }
    const hold = await this.writer.reserve(turn);
    progress.hold = hold;
    yield { event: 'sources', data: { sources } };
    if (isAborted(signal)) {
      return;
    }
    yield* this.writer.write(
      {
        turn,
        client: turn.client,
        hold,
        passages,
        records,
        sources,
        scope,
        embedding,
        base,
      },
      signal,
      progress,
    );
  }

  /**
   * The scoped tender's risk radar as a record, as its page shows it: current
   * rules only, pending and unsupported stated rather than left out (an absent
   * radar would read as a clean one). Like the other records it is optional
   * to the answer: a failed read costs the record, not the reply.
   */
  private async radarRecord(noticeId: string | null): Promise<ChatRecord | null> {
    if (noticeId === null) {
      return null;
    }
    try {
      return radarRecord(noticeId, await this.radar.forNotice(noticeId));
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), noticeId },
        'chat radar lookup failed; answering without it',
      );
      return null;
    }
  }
}
