import { type AiCallStatus, type AiFeature, ensureError } from '@pintell/contracts';

import { classifySdkError, failureForStop, messageText } from './claude-call.js';
import { type ClaudeClient, type ClaudeMessage, TextListenerError } from './claude-client.js';
import { costOfLines, usageLines } from './cost.js';

/** One model call as the AI usage log keeps it (`ai_calls`). */
export interface AiCallRecord {
  readonly feature: AiFeature;
  readonly model: string;
  readonly status: AiCallStatus;
  readonly failure: string | null;
  readonly detail: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  readonly costUsd: number;
  readonly durationMs: number;
}

/** Where calls are written. It reports its own failures; a lost record never fails a call. */
export interface AiCallSink {
  record(call: AiCallRecord): Promise<void>;
}

const NO_USAGE = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsd: 0,
};

function answered(
  message: ClaudeMessage,
  asked: number,
): Omit<AiCallRecord, 'feature' | 'durationMs'> {
  const { usage, costUsd } = costOfLines(usageLines(message));
  // A server-tool turn paused on purpose (web search) is continued by its caller, not failed.
  const stop = message.stop_reason === 'pause_turn' ? null : failureForStop(message, asked);
  const answersInText = message.stop_reason !== 'tool_use' && message.stop_reason !== 'pause_turn';
  const empty = stop === null && answersInText && messageText(message).trim() === '';
  return {
    model: message.model,
    status: stop === null && !empty ? 'ok' : 'failed',
    failure: stop?.reason ?? (empty ? 'empty_response' : null),
    detail: stop?.message ?? null,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadInputTokens,
    cacheWriteTokens: usage.cacheCreationInputTokens,
    costUsd,
  };
}

function thrown(error: Error, model: string): Omit<AiCallRecord, 'feature' | 'durationMs'> {
  const reason =
    error instanceof TextListenerError ? 'listener_failed' : (classifySdkError(error) ?? 'error');
  return { model, status: 'failed', failure: reason, detail: error.message, ...NO_USAGE };
}

/**
 * A client that records every call it passes on: what it was for (the
 * caller's `feature`), which model answered, whether it worked and why not,
 * the tokens and the cost — answered, refused, cut off or failed in transit.
 * The answer and any error reach the caller exactly as before; the record is
 * written beside them and never waited on.
 */
export function withCallRecorder(
  client: ClaudeClient,
  sink: AiCallSink,
  now: () => number = () => performance.now(),
): ClaudeClient {
  return {
    async send(request, options = {}) {
      const feature = options.feature ?? 'other';
      const started = now();
      const write = (call: Omit<AiCallRecord, 'feature' | 'durationMs'>): void => {
        const durationMs = Math.max(0, Math.round(now() - started));
        void sink.record({ ...call, feature, durationMs }).catch(() => undefined);
      };
      let message: ClaudeMessage;
      try {
        message = await client.send(request, options);
      } catch (caught) {
        write(thrown(ensureError(caught), request.model));
        throw caught;
      }
      write(answered(message, request.max_tokens));
      return message;
    },
  };
}
