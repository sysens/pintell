import { Injectable } from '@nestjs/common';
import { CHAT_PROMPT_VERSION } from '@pintell/ai/chat';
import {
  type ChatClaim,
  type ChatSource,
  type ChatStreamEvent,
  type ChatUnansweredReason,
  ensureError,
  type RetrievalDegradedReason,
  type RetrievalMode,
} from '@pintell/contracts';
import {
  AnswerCache,
  type AnswerScope,
  type CachedAnswer,
  type QueryEmbedding,
  vectorOf,
} from '@pintell/search';
import { InjectPinoLogger } from 'nestjs-pino';

import { notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import type { TokenUsageReport } from '../../infrastructure/quota/token-quota.service.js';
import { type PreparedTurn, stage } from './chat-turn.js';
import { answerText, titleFrom, toConversation, toMessage } from './chat-view.js';
import { ConversationGoneError, ConversationsRepository } from './conversations.repository.js';

/** An answer as it is stored and cached, however it was produced. */
export interface FinishedAnswer {
  readonly claims: readonly ChatClaim[];
  readonly sources: readonly ChatSource[];
  readonly unsupported: number;
  readonly retrieval: RetrievalMode | null;
  readonly degradedReason: RetrievalDegradedReason | null;
  /** Passages found but never written into sentences, and why. */
  readonly unanswered: ChatUnansweredReason | null;
  readonly model: string | null;
  readonly routeTier: string | null;
  /** `exact` / `semantic` on a cache hit; null when the answer was produced now. */
  readonly cacheTier: string | null;
  readonly usage: TokenUsageReport;
}

export const NO_USAGE: TokenUsageReport = { inputTokens: 0, outputTokens: 0 };

/**
 * What a chat turn remembers: the stored conversation and the answer cache.
 * Cache trouble is logged and costs a model call, never the answer.
 */
@Injectable()
export class ChatMemory {
  constructor(
    private readonly answers: AnswerCache,
    private readonly conversations: ConversationsRepository,
    @InjectPinoLogger(ChatMemory.name) private readonly logger: LogSink,
  ) {}

  async lookup(
    question: string,
    scope: AnswerScope,
    embedding: QueryEmbedding,
  ): Promise<CachedAnswer | null> {
    try {
      return await this.answers.lookup({ question, scope, embedding: vectorOf(embedding) });
    } catch (error) {
      this.logger.warn({ err: ensureError(error) }, 'answer cache lookup failed; answering fresh');
      return null;
    }
  }

  /** A cached answer, replayed in the same event order a fresh one streams in. */
  async *replay(
    turn: PreparedTurn,
    cached: CachedAnswer,
  ): AsyncGenerator<ChatStreamEvent, void, undefined> {
    yield stage('reading', { sources: cached.sources.length });
    yield { event: 'sources', data: { sources: cached.sources } };
    for (const [index, claim] of cached.claims.entries()) {
      yield { event: 'claim', data: { index, claim } };
    }
    yield await this.finish(turn, {
      claims: cached.claims,
      sources: cached.sources,
      unsupported: 0,
      retrieval: null,
      degradedReason: null,
      unanswered: null,
      model: cached.model,
      routeTier: null,
      cacheTier: cached.tier,
      usage: NO_USAGE,
    });
  }

  /**
   * Stores the question and the answer — after the model call, in one short
   * transaction — and builds the terminal `answer` event. A conversation
   * deleted while its answer was being written is reported as not found.
   * An unwritten answer's reason is kept in the degraded-reason column, as the
   * legacy chat kept it; the retrieval mode stays in its own column.
   */
  async finish(turn: PreparedTurn, answer: FinishedAnswer): Promise<ChatStreamEvent> {
    const answeredAt = new Date(Math.max(Date.now(), turn.askedAt.getTime() + 1));
    let stored;
    try {
      stored = await this.conversations.persistTurn({
        conversationId: turn.conversation?.id ?? null,
        userId: turn.userId,
        organizationId: turn.organizationId,
        noticeId: turn.noticeId,
        title: titleFrom(turn.body.question),
        question: turn.body.question,
        askedAt: turn.askedAt,
        answeredAt,
        answer: {
          text: answerText(answer.claims),
          claims: [...answer.claims],
          sources: [...answer.sources],
          retrieval: answer.retrieval,
          degradedReason: answer.unanswered ?? answer.degradedReason,
          unsupportedClaims: answer.unsupported,
          model: answer.model,
          routeTier: answer.routeTier,
          cacheTier: answer.cacheTier,
          promptVersion: CHAT_PROMPT_VERSION,
          latencyMs: answeredAt.getTime() - turn.askedAt.getTime(),
          inputTokens: answer.usage.inputTokens,
          outputTokens: answer.usage.outputTokens,
        },
      });
    } catch (error) {
      if (error instanceof ConversationGoneError) {
        throw notFound('The conversation was deleted.');
      }
      throw error;
    }
    const message = toMessage(stored.message, (id) => {
      this.logger.error({ messageId: id }, 'a chat message just stored does not parse');
    });
    return {
      event: 'answer',
      data: { message, conversation: toConversation(stored.conversation) },
    };
  }

  /**
   * The cache rules decide: never a follow-up, an answer read from the
   * organization's own uploads (`readsPrivate`), a degraded answer or one citing a record.
   */
  async remember(
    turn: PreparedTurn,
    scope: AnswerScope,
    embedding: QueryEmbedding,
    answer: FinishedAnswer,
    readsPrivate: boolean,
  ): Promise<void> {
    try {
      await this.answers.store({
        question: turn.body.question,
        scope,
        embedding: vectorOf(embedding),
        model: answer.model,
        standalone: turn.history.length === 0,
        readsPrivate,
        degradedReason: answer.degradedReason,
        claims: answer.claims,
        sources: answer.sources,
      });
    } catch (error) {
      this.logger.warn({ err: ensureError(error) }, 'answer not cached');
    }
  }
}
