import { isApiRequestError } from '@pintell/api-client';
import type {
  ChatClaim,
  ChatMessage,
  ChatSource,
  ChatStage,
  ChatStreamEvent,
  Conversation,
  ErrorCode,
  RetrievalDegradedReason,
} from '@pintell/contracts';

/** One answer while it streams, and after it ends. */
export interface LiveAnswer {
  question: string;
  status: 'streaming' | 'done' | 'failed';
  stage: ChatStage | null;
  /** Passages actually selected (`reading` stage). */
  reading: number | null;
  degradedReason: RetrievalDegradedReason | null;
  sources: readonly ChatSource[];
  /** Claims by sentence index; a hole is a sentence still being written. */
  claims: readonly (ChatClaim | undefined)[];
  /** The unfinished sentence: replaced (never appended) by each `draft`, removed by its `claim`. */
  draft: { index: number; text: string } | null;
  message: ChatMessage | null;
  conversation: Conversation | null;
  error: { code: ErrorCode; message: string | null } | null;
}

export type LiveAnswerAction =
  | { type: 'start'; question: string }
  | { type: 'event'; event: ChatStreamEvent }
  | { type: 'failure'; error: Error }
  | { type: 'reset' };

export function startAnswer(question: string): LiveAnswer {
  return {
    question,
    status: 'streaming',
    stage: null,
    reading: null,
    degradedReason: null,
    sources: [],
    claims: [],
    draft: null,
    message: null,
    conversation: null,
    error: null,
  };
}

function withClaim(
  claims: readonly (ChatClaim | undefined)[],
  index: number,
  claim: ChatClaim,
): (ChatClaim | undefined)[] {
  const next = [...claims];
  while (next.length < index) {
    next.push(undefined);
  }
  next[index] = claim;
  return next;
}

function applyEvent(state: LiveAnswer, event: ChatStreamEvent): LiveAnswer {
  switch (event.event) {
    case 'stage':
      return {
        ...state,
        stage: event.data.stage,
        reading: event.data.stage === 'reading' ? event.data.sources : state.reading,
        degradedReason: event.data.reason ?? state.degradedReason,
      };
    case 'sources':
      return { ...state, sources: event.data.sources };
    case 'draft':
      return { ...state, draft: { index: event.data.index, text: event.data.text } };
    case 'claim':
      return {
        ...state,
        claims: withClaim(state.claims, event.data.index, event.data.claim),
        draft: state.draft?.index === event.data.index ? null : state.draft,
      };
    case 'answer':
      return {
        ...state,
        status: 'done',
        draft: null,
        message: event.data.message,
        conversation: event.data.conversation,
        sources: event.data.message.sources,
        claims: event.data.message.claims,
        degradedReason: event.data.message.degradedReason,
      };
    case 'error':
      return { ...state, status: 'failed', draft: null, error: event.data };
  }
}

/**
 * The live answer's state machine. Events after a terminal one are ignored
 * (the client stops reading at `answer`/`error`, but a late event from an
 * aborted stream must not resurrect it).
 */
export function liveAnswerReducer(
  state: LiveAnswer | null,
  action: LiveAnswerAction,
): LiveAnswer | null {
  switch (action.type) {
    case 'start':
      return startAnswer(action.question);
    case 'reset':
      return null;
    case 'event':
      return state?.status === 'streaming' ? applyEvent(state, action.event) : state;
    case 'failure':
      if (state?.status !== 'streaming') {
        return state;
      }
      return {
        ...state,
        status: 'failed',
        draft: null,
        error: {
          code: isApiRequestError(action.error) ? action.error.code : 'service_unavailable',
          message: null,
        },
      };
  }
}

/** The finished claims in order, without the holes of sentences still being written. */
export function settledClaims(claims: readonly (ChatClaim | undefined)[]): ChatClaim[] {
  return claims.filter((claim): claim is ChatClaim => claim !== undefined);
}
