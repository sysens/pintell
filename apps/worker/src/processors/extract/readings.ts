import type { CallMeta } from '@pintell/ai';
import { mergeTenderRules, type ScopeSummary } from '@pintell/ai/extraction';
import {
  REVIEW_CONFIDENCE_THRESHOLD,
  type ReviewStatus,
  type TenderRulesDraft,
} from '@pintell/contracts';
import { type LayerUsage, type ModelLayer, sourceVerifier } from '@pintell/domain/compliance';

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
  /** The selection's rules this source states, every quote found in it; else null. */
  readonly tenderRules: TenderRulesDraft | null;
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

/**
 * Rules whose every quote is in the source they were read from. The rules of a
 * selection decide gates (a JV the tender forbids, a language), where a false
 * pass is the costliest mistake, so one quote the source does not hold drops
 * the whole reading rather than the one sentence: which field it backed is
 * not recorded.
 */
export function groundedRules(
  rules: TenderRulesDraft | null,
  source: string,
): TenderRulesDraft | null {
  if (rules === null) {
    return null;
  }
  const verify = sourceVerifier(source);
  return rules.evidenceQuotes.every((quote) => verify(quote) === 'verified') ? rules : null;
}

/**
 * A reading's grounded rules, with the run-stat note saying whether grounding
 * dropped rules the model did state: a silent drop would look like a tender
 * that states no rules at all.
 */
export function groundedReading(
  rules: TenderRulesDraft | null,
  source: string,
): { readonly rules: TenderRulesDraft | null; readonly notes: { tender_rules_dropped: number } } {
  const kept = groundedRules(rules, source);
  return { rules: kept, notes: { tender_rules_dropped: rules !== null && kept === null ? 1 : 0 } };
}

/**
 * The pass's rules, the notice body's first, then each document's, field by
 * field: a rule two sources state differently is left unknown and flagged.
 */
export function chooseTenderRules(readings: readonly ModelReading[]): TenderRulesDraft | null {
  const body = readings.filter((reading) => reading.layer === 'L2');
  const documents = readings.filter((reading) => reading.layer !== 'L2');
  return mergeTenderRules([...body, ...documents].map((reading) => reading.tenderRules));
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
