import { Injectable } from '@nestjs/common';
import type { ClaudeClient } from '@pintell/ai';
import {
  buildChatRequest,
  type ChatAnswerResult,
  type ChatRecord,
  type ChatStreamEvent as AnswerEvent,
  routeQuestion,
  streamChatAnswer,
} from '@pintell/ai/chat';
import type { ChatSource, ChatStreamEvent } from '@pintell/contracts';
import {
  type AnswerScope,
  type QueryEmbedding,
  type SearchHit,
  toChatPassage,
} from '@pintell/search';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../common/logging/log-sink.js';
import { TokenQuotaService } from '../../infrastructure/quota/token-quota.service.js';
import { streamWhile } from '../models/event-channel.js';
import { failureCode } from '../models/model-failure.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { abortedUsage, QuotaHold, usageOf } from '../models/quota-hold.js';
import { ChatMemory, type FinishedAnswer } from './chat-memory.service.js';
import { isAborted, type PreparedTurn, stage, streamError, toStreamEvent } from './chat-turn.js';

/** Where a turn stands with its reservation, for the exit path that closes it. */
export interface Progress {
  hold: QuotaHold | null;
  modelStarted: boolean;
  /** Characters of answer text the reader received, for billing an aborted stream. */
  streamedChars: number;
}

/**
 * Ends the reservation on every exit, including the reader going away
 * mid-stream: a started call is charged for its estimated prompt and the text
 * already sent (the provider bills a cancelled stream), anything else released.
 */
export async function closeHold(progress: Progress, promptTokens: number): Promise<void> {
  if (progress.hold === null) {
    return;
  }
  if (progress.modelStarted) {
    await progress.hold.settle(abortedUsage(promptTokens, progress.streamedChars));
  } else {
    await progress.hold.release();
  }
}

/** What retrieval produced for the model to write from. */
export interface WriteJob {
  readonly turn: PreparedTurn;
  readonly client: ClaudeClient;
  readonly hold: QuotaHold;
  readonly passages: readonly SearchHit[];
  readonly records: readonly ChatRecord[];
  readonly sources: readonly ChatSource[];
  readonly scope: AnswerScope;
  readonly embedding: QueryEmbedding;
  readonly base: Pick<FinishedAnswer, 'retrieval' | 'degradedReason'>;
}

/**
 * The paid half of a chat turn: the reservation, one model call streamed
 * claim by claim, the settlement of what the provider reported, the stored
 * answer and the cache.
 */
@Injectable()
export class ChatWriter {
  constructor(
    private readonly runtime: ModelRuntime,
    private readonly quota: TokenQuotaService,
    private readonly memory: ChatMemory,
    @InjectPinoLogger(ChatWriter.name) private readonly logger: LogSink,
  ) {}

  /**
   * The turn's worst case, held just before the model is called. Refuses with
   * 429 `quota_exhausted` — in-band on the stream, a JSON error on `POST /v1/chat`.
   */
  async reserve(turn: PreparedTurn): Promise<QuotaHold> {
    const reservation = await this.quota.reserve(
      turn.organizationId,
      turn.promptTokens + this.runtime.config.chat.maxTokens,
    );
    return new QuotaHold(this.quota, reservation, this.logger);
  }

  async *write(
    job: WriteJob,
    signal: AbortSignal,
    progress: Progress,
  ): AsyncGenerator<ChatStreamEvent, void, undefined> {
    const { turn } = job;
    const route = routeQuestion({
      question: turn.body.question,
      noticeId: turn.noticeId,
      historyTurns: turn.history.length,
      deep: this.runtime.config.chat.deep,
      fast: this.runtime.config.chat.fast,
    });
    const built = buildChatRequest({
      question: turn.body.question,
      passages: job.passages.map(toChatPassage),
      records: job.records,
      localeHint: turn.body.locale,
      history: turn.history,
      settings: {
        model: route.model,
        effort: route.effort,
        maxTokens: this.runtime.config.chat.maxTokens,
        refusalFallback: this.runtime.config.chat.refusalFallback,
      },
    });
    yield stage('writing');
    progress.modelStarted = true;
    const drafts = new Map<number, number>();
    const stream = streamWhile<AnswerEvent, ChatAnswerResult>((emit) =>
      streamChatAnswer(job.client, built, { signal, onEvent: emit }),
    );
    let next = await stream.next();
    while (next.done !== true) {
      if (next.value.type === 'draft') {
        drafts.set(next.value.index, next.value.text.length);
        progress.streamedChars = [...drafts.values()].reduce((sum, chars) => sum + chars, 0);
      }
      yield toStreamEvent(next.value);
      next = await stream.next();
    }
    const result = next.value;
    if (!result.ok) {
      if (result.reason === 'aborted' || isAborted(signal)) {
        return;
      }
      if (result.meta === null) {
        await job.hold.release();
      } else {
        await job.hold.settle(usageOf(result.meta));
      }
      this.logger.warn({ reason: result.reason, detail: result.message }, 'chat answer failed');
      yield streamError(failureCode(result.reason));
      return;
    }
    await job.hold.settle(usageOf(result.meta));
    const finished: FinishedAnswer = {
      ...job.base,
      claims: result.value.claims.map((claim) => ({
        text: claim.text,
        sourceIndexes: claim.sources,
      })),
      sources: job.sources,
      unsupported: result.value.unsupported,
      unanswered: null,
      model: result.meta.model,
      routeTier: route.tier,
      cacheTier: null,
      usage: usageOf(result.meta),
    };
    const answer = await this.memory.finish(turn, finished);
    // The cache is shared across organizations; an answer read from this one's uploads is not.
    const readsPrivate = job.passages.some((hit) => hit.isPrivate);
    await this.memory.remember(turn, job.scope, job.embedding, finished, readsPrivate);
    yield answer;
  }
}
