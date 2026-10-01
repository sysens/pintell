import type { ClaudeClient } from '@pintell/ai';
import {
  CHAT_SYSTEM_PROMPT,
  type ChatTurn,
  type ChatStreamEvent as AnswerEvent,
  PASSAGE_MAX_CHARS,
} from '@pintell/ai/chat';
import type {
  ChatStage,
  ChatStreamBody,
  ChatStreamEvent,
  ErrorCode,
  RetrievalDegradedReason,
  StreamError,
} from '@pintell/contracts';

import { AppError } from '../../common/errors/app-error.js';
import { tokensForChars } from '../models/quota-hold.js';
import type { ConversationRow } from './conversations.repository.js';

/** Passages the retriever returns for selection (the brief's 16). */
export const RETRIEVAL_LIMIT = 16;
/** Passages the model is shown after selection. */
export const PASSAGES_SHOWN = 8;
/** Room for the live records (open notice, open tenders) beside the passages. */
const RECORD_BUDGET_CHARS = 3_000;
const REQUEST_OVERHEAD_CHARS = 600;

/** Everything decided before the stream opens, while a refusal can still be a JSON response. */
export interface PreparedTurn {
  readonly userId: string;
  readonly organizationId: string;
  readonly body: ChatStreamBody;
  /** The thread's scope: the conversation's notice when continuing one, else the request's. */
  readonly noticeId: string | null;
  readonly conversation: ConversationRow | null;
  readonly history: readonly ChatTurn[];
  /** Null on a deployment without a model: the passages are returned unwritten. */
  readonly client: ClaudeClient | null;
  /** Prompt tokens the reservation assumes; what an aborted call is charged for input. */
  readonly promptTokens: number;
  readonly askedAt: Date;
}

/**
 * The largest prompt this turn can send: system prompt, the replayed
 * history, every passage at its compression cap, the records and the
 * question. Reserved just before the model call, so an answer that needs no
 * model (a cache hit, nothing found) never touches the allowance.
 */
export function estimatePromptTokens(question: string, history: readonly ChatTurn[]): number {
  const historyChars = history.reduce((sum, turn) => sum + turn.text.length, 0);
  return tokensForChars(
    CHAT_SYSTEM_PROMPT.length +
      historyChars +
      PASSAGES_SHOWN * PASSAGE_MAX_CHARS +
      RECORD_BUDGET_CHARS +
      question.length +
      REQUEST_OVERHEAD_CHARS,
  );
}

export function stage(
  name: ChatStage,
  details: { sources?: number; reason?: RetrievalDegradedReason } = {},
): ChatStreamEvent {
  return {
    event: 'stage',
    data: { stage: name, sources: details.sources ?? null, reason: details.reason ?? null },
  };
}

export function streamError(code: ErrorCode, message: string | null = null): ChatStreamEvent {
  return { event: 'error', data: { code, message } };
}

/**
 * An in-band failure (a model call that failed after the stream opened) as
 * the HTTP error `POST /v1/chat` answers with: provider trouble is a
 * retryable 503, anything else a 500.
 */
export function turnFailure(error: StreamError): AppError {
  const message = error.message ?? undefined;
  if (error.code === 'service_unavailable') {
    return new AppError(error.code, 503, message, { retryAfterSeconds: 5 });
  }
  return new AppError(error.code, error.code === 'feature_disabled' ? 503 : 500, message);
}

/** Read through a call: the flag changes while the stream awaits, which narrowing cannot see. */
export function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

/**
 * The model's streaming events as contract events. A claim whose citations
 * all failed is withdrawn by replacing its draft with an empty one: the
 * contract has no withdrawal event, and a stale half-sentence must not stay
 * on screen until the final answer replaces the list.
 */
export function toStreamEvent(event: AnswerEvent): ChatStreamEvent {
  switch (event.type) {
    case 'draft':
      return { event: 'draft', data: { index: event.index, text: event.text } };
    case 'claim':
      return {
        event: 'claim',
        data: {
          index: event.index,
          claim: { text: event.claim.text, sourceIndexes: event.claim.sources },
        },
      };
    case 'unsupported':
      return { event: 'draft', data: { index: event.index, text: '' } };
  }
}
