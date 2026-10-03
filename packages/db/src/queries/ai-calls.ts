import { type AiCallStatus, type AiFeature, ensureError } from '@pintell/contracts';

import type { Executor } from '../client.js';
import { aiCalls } from '../schema/ai-calls.js';

/** One model call as `ai_calls` keeps it. */
export interface AiCallRow {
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

const DETAIL_CHARS = 500;

function count(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/**
 * An `AiCallSink` (@pintell/ai) over `ai_calls`: a write that fails is
 * reported to `onError` and dropped, so the log never fails a model call.
 */
export function aiCallSink(
  db: Executor,
  onError: (error: Error, call: AiCallRow) => void,
): { record(call: AiCallRow): Promise<void> } {
  return {
    async record(call) {
      try {
        await recordAiCall(db, call);
      } catch (caught) {
        onError(ensureError(caught), call);
      }
    },
  };
}

/** Records one call; the API and the workers write through this one function. */
export async function recordAiCall(db: Executor, call: AiCallRow): Promise<void> {
  await db.insert(aiCalls).values({
    feature: call.feature,
    model: call.model.slice(0, 200),
    status: call.status,
    failure: call.status === 'failed' ? (call.failure ?? 'unknown') : null,
    detail: call.detail?.slice(0, DETAIL_CHARS) ?? null,
    inputTokens: count(call.inputTokens),
    outputTokens: count(call.outputTokens),
    cacheReadTokens: count(call.cacheReadTokens),
    cacheWriteTokens: count(call.cacheWriteTokens),
    costUsd: Math.max(0, call.costUsd).toFixed(6),
    durationMs: count(call.durationMs),
  });
}
