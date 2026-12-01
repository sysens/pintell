import {
  AnthropicError,
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
  UnprocessableEntityError,
} from '@anthropic-ai/sdk';
import { type AiFeature, ensureError } from '@pintell/contracts';

import type { ClaudeClient, ClaudeMessage, ClaudeRequest } from './claude-client.js';
import { costOfLines, type TokenUsage, usageLines } from './cost.js';
import type { AiFailure, AiFailureReason } from './failure.js';

/** What one model call cost and how it ended, recorded on every outcome. */
export interface CallMeta {
  /** The model that produced the returned message (the fallback model, if one served). */
  model: string;
  promptVersion: string;
  stopReason: ClaudeMessage['stop_reason'];
  usage: TokenUsage;
  costUsd: number;
  durationMs: number;
  /** True when the server-side refusal fallback ran for this response. */
  fallbackUsed: boolean;
}

export type ClaudeCallResult =
  | { ok: true; text: string; message: ClaudeMessage; meta: CallMeta }
  | ({ ok: false; meta: CallMeta | null } & AiFailure);

export interface CallOptions {
  promptVersion: string;
  /** What the call is for, as the AI usage log records it. */
  feature?: AiFeature;
  onText?: (delta: string) => void;
  signal?: AbortSignal;
  /** Monotonic milliseconds; injectable so tests are deterministic. */
  now?: () => number;
}

/**
 * Sends one request and classifies the outcome. Never throws for a model or
 * transport failure — only for programmer errors (a non-SDK exception, such as
 * a failing text listener), which must surface rather than be recorded as an
 * outage.
 *
 * The stop reason is checked before any content is read: a refusal arrives as
 * HTTP 200 with empty or partial content, and a `max_tokens` stop leaves a
 * structured answer cut mid-object.
 */
export async function callClaude(
  client: ClaudeClient,
  request: ClaudeRequest,
  options: CallOptions,
): Promise<ClaudeCallResult> {
  const now = options.now ?? (() => performance.now());
  const started = now();
  let message: ClaudeMessage;
  try {
    message = await client.send(request, {
      ...(options.onText === undefined ? {} : { onText: options.onText }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
      ...(options.feature === undefined ? {} : { feature: options.feature }),
    });
  } catch (caught) {
    const error = ensureError(caught);
    const reason = classifySdkError(error);
    if (reason === null) {
      throw error;
    }
    return { ok: false, reason, message: error.message.slice(0, 500), meta: null };
  }

  const meta = describeCall(message, options.promptVersion, Math.round(now() - started));
  const stopFailure = failureForStop(message, request.max_tokens);
  if (stopFailure !== null) {
    return { ok: false, ...stopFailure, meta };
  }
  const text = messageText(message);
  if (text.trim() === '') {
    return { ok: false, reason: 'empty_response', message: 'The response carried no text.', meta };
  }
  return { ok: true, text, message, meta };
}

export function describeCall(
  message: ClaudeMessage,
  promptVersion: string,
  durationMs: number,
): CallMeta {
  const { usage, costUsd } = costOfLines(usageLines(message));
  return {
    model: message.model,
    promptVersion,
    stopReason: message.stop_reason,
    usage,
    costUsd,
    durationMs,
    fallbackUsed: (message.usage.iterations ?? []).some(
      (entry) => entry.type === 'fallback_message',
    ),
  };
}

/**
 * The visible answer: every text block, in order. Iterating rather than
 * indexing `content[0]` matters — thinking, server-tool and `fallback` blocks
 * share the array — and joining matters too: after a mid-stream refusal
 * fallback the partial text and its continuation arrive as separate blocks.
 */
export function messageText(message: Pick<ClaudeMessage, 'content'>): string {
  let text = '';
  for (const block of message.content) {
    if (block.type === 'text') {
      text += block.text;
    }
  }
  return text;
}

/**
 * Why the answer stopped short, if it did. A cut-off names the output it got
 * and, when the caller passes it, the budget it asked: a provider or gateway
 * that stops below what was asked shows in the record as `8192 of 16000`.
 */
export function failureForStop(message: ClaudeMessage, asked?: number): AiFailure | null {
  switch (message.stop_reason) {
    case 'refusal': {
      const category = message.stop_details?.category ?? 'unspecified';
      return {
        reason: 'refused',
        message: `The model declined the request (category: ${category}).`,
      };
    }
    case 'max_tokens': {
      const got = String(message.usage.output_tokens);
      const budget =
        asked === undefined
          ? `${got} output tokens`
          : `${got} output tokens of ${String(asked)} asked`;
      return { reason: 'max_tokens', message: `The answer was cut off at max_tokens: ${budget}.` };
    }
    case 'model_context_window_exceeded':
      return {
        reason: 'context_window_exceeded',
        message: 'The request exceeded the context window.',
      };
    case 'pause_turn':
      return { reason: 'paused', message: 'A server-tool turn paused before finishing.' };
    case 'end_turn':
    case 'stop_sequence':
    case 'tool_use':
    case 'compaction':
    case null:
      return null;
  }
}

/**
 * Maps the SDK's typed errors to a reason, most specific class first (the
 * timeout error is a connection error; every class is an `APIError`).
 * Returns null for anything that is not an SDK error.
 */
export function classifySdkError(error: Error): AiFailureReason | null {
  if (error instanceof APIUserAbortError) {
    return 'aborted';
  }
  if (error instanceof APIConnectionTimeoutError) {
    return 'timeout';
  }
  if (error instanceof APIConnectionError) {
    return 'connection';
  }
  if (error instanceof RateLimitError) {
    return 'rate_limited';
  }
  if (error instanceof AuthenticationError) {
    return 'authentication';
  }
  if (error instanceof PermissionDeniedError) {
    return 'permission_denied';
  }
  if (error instanceof BadRequestError || error instanceof UnprocessableEntityError) {
    return 'bad_request';
  }
  if (error instanceof NotFoundError) {
    return 'not_found';
  }
  if (error instanceof InternalServerError) {
    return error.status === 529 ? 'overloaded' : 'server_error';
  }
  if (error instanceof APIError) {
    if (error.status === 402) {
      return 'payment_required';
    }
    return error.status === 529 ? 'overloaded' : 'api_error';
  }
  if (error instanceof AnthropicError) {
    return 'api_error';
  }
  return null;
}
