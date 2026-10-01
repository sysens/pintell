import type { CallMeta } from '@pintell/ai';
import type { ScopeSummary } from '@pintell/ai/extraction';
import { REVIEW_CONFIDENCE_THRESHOLD, type ReviewStatus } from '@pintell/contracts';
import type { LayerUsage, ModelLayer } from '@pintell/domain/compliance';

/**
 * What a model call said beyond its drafts. The layer contract carries drafts
 * and usage only; the scope summary, the answer's own confidence and the
 * prompt-cache counters travel here, beside the pass, to the run row.
 */
export interface ModelReading {
  readonly layer: ModelLayer;
  /** Null for the notice body. */
  readonly documentId: string | null;
  readonly summary: ScopeSummary | null;
  /** The answer's `extractionConfidence`; null when no call of the reading succeeded. */
  readonly confidence: number | null;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
}

/** The notice-level summary row, as `notice_summaries` stores it. */
export interface SummaryWrite {
  readonly scopeSummary: string;
  readonly scopeSummaryUz: string;
  readonly scopeSummaryRu: string;
  readonly extractionConfidence: number | null;
  readonly reviewStatus: ReviewStatus;
}

/** Below the threshold a row (or a summary) waits for an operator (technical task §2.4). */
export function reviewStatusFor(confidence: number | null): ReviewStatus {
  return confidence !== null && confidence < REVIEW_CONFIDENCE_THRESHOLD
    ? 'pending'
    : 'not_required';
}

/**
 * The summary a pass keeps: the notice body's (L2) when it wrote one, else the
 * first document read whole, in reading order — the Terms of Reference first,
 * because that is the order L3 reads in.
 */
export function chooseSummary(readings: readonly ModelReading[]): ScopeSummary | null {
  const body = readings.find((reading) => reading.layer === 'L2' && reading.summary !== null);
  return body?.summary ?? readings.find((reading) => reading.summary !== null)?.summary ?? null;
}

/** The least confident answer decides: one garbled source is enough to ask a reviewer. */
export function lowestConfidence(readings: readonly ModelReading[]): number | null {
  const values = readings.flatMap((reading) =>
    reading.confidence === null ? [] : [reading.confidence],
  );
  return values.length === 0 ? null : Math.min(...values);
}

export function summaryWrite(
  summary: ScopeSummary | null,
  confidence: number | null,
): SummaryWrite | null {
  if (summary === null) {
    return null;
  }
  return {
    scopeSummary: summary.en,
    scopeSummaryUz: summary.uz,
    scopeSummaryRu: summary.ru,
    extractionConfidence: confidence,
    reviewStatus: reviewStatusFor(confidence),
  };
}

/** Distinct non-empty values, first-seen order. */
function distinct(values: readonly string[]): string[] {
  return [...new Set(values.filter((value) => value.trim() !== ''))];
}

/**
 * The spend of a set of calls in the layer contract's terms. Cost goes to
 * integer micro-dollars once, here, so totals add without float drift.
 */
export function usageOfCalls(calls: readonly CallMeta[]): LayerUsage {
  const models = distinct(calls.map((call) => call.model));
  const prompts = distinct(calls.map((call) => call.promptVersion));
  return {
    model: models.length === 0 ? null : models.join(','),
    promptVersion: prompts.length === 0 ? null : prompts.join(','),
    inputTokens: calls.reduce((sum, call) => sum + call.usage.inputTokens, 0),
    outputTokens: calls.reduce((sum, call) => sum + call.usage.outputTokens, 0),
    costMicroUsd: calls.reduce((sum, call) => sum + Math.round(call.costUsd * 1e6), 0),
    durationMs: calls.length === 0 ? null : calls.reduce((sum, call) => sum + call.durationMs, 0),
  };
}

export function cacheTokensOf(calls: readonly CallMeta[]): {
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
} {
  return {
    cacheReadTokens: calls.reduce((sum, call) => sum + call.usage.cacheReadInputTokens, 0),
    cacheWriteTokens: calls.reduce((sum, call) => sum + call.usage.cacheCreationInputTokens, 0),
  };
}
