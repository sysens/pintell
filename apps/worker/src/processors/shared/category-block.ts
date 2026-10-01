import type {
  CategorySource,
  ConsultingAudience,
  ConsultingSubcategory,
  TenderCategory,
} from '@pintell/contracts';
import {
  type CategoryGuess,
  classifyAudience,
  classifySubcategory,
  describeCategoryGuess,
} from '@pintell/domain/tenders';

/** A decided direction, before it becomes columns. */
export interface CategoryDecision {
  readonly category: TenderCategory;
  /** Null only for `unknown`: nothing decided it, so the next classify sweep may. */
  readonly source: CategorySource | null;
  readonly confidence: number | null;
  readonly rationale: string | null;
}

/** The notice facts the consulting split reads. */
export interface ConsultingInput {
  readonly description: string | null;
  readonly projectName: string | null;
  readonly noticeText: string;
  readonly procurementMethodCode: string | null;
  readonly procurementMethodName: string | null;
  /** The audience the source states outright (ADB's consultant type), preferred to inference. */
  readonly audienceHint?: ConsultingAudience | null;
}

/** The category block of a `notices` row, written together or not at all. */
export interface CategoryColumns {
  readonly category: TenderCategory;
  readonly categorySource: CategorySource | null;
  readonly categoryConfidence: number | null;
  readonly categoryRationale: string | null;
  readonly categoryUpdatedAt: Date;
  readonly subcategory: ConsultingSubcategory | null;
  readonly subcategoryConfidence: number | null;
  readonly consultingAudience: ConsultingAudience | null;
}

/** The console column is a diagnostic trace, not prose; model rationales are capped. */
const RATIONALE_MAX_CHARS = 1000;

export function decisionFromGuess(guess: CategoryGuess): CategoryDecision {
  return guess.category === 'unknown'
    ? {
        category: 'unknown',
        source: null,
        confidence: null,
        rationale: describeCategoryGuess(guess),
      }
    : {
        category: guess.category,
        source: guess.source,
        confidence: guess.confidence,
        rationale: describeCategoryGuess(guess),
      };
}

function clampConfidence(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Math.min(1, Math.max(0, value));
}

/**
 * The columns for a decision. Subcategory and audience exist only for
 * Consulting — the database refuses them on any other direction
 * (`notices_subcategory_requires_consulting`, `notices_audience_requires_consulting`),
 * and legacy D35/D37b split only Consulting because the others are narrow
 * enough to act on.
 */
export function categoryColumns(
  decision: CategoryDecision,
  input: ConsultingInput,
  now: Date,
): CategoryColumns {
  const base = {
    category: decision.category,
    categorySource: decision.source,
    categoryConfidence: clampConfidence(decision.confidence),
    categoryRationale: decision.rationale?.slice(0, RATIONALE_MAX_CHARS) ?? null,
    categoryUpdatedAt: now,
  };
  if (decision.category !== 'consulting') {
    return { ...base, subcategory: null, subcategoryConfidence: null, consultingAudience: null };
  }
  const sub = classifySubcategory({
    category: 'consulting',
    description: input.description,
    projectName: input.projectName,
    noticeText: input.noticeText,
  });
  const audience =
    input.audienceHint ??
    classifyAudience({
      category: 'consulting',
      procurementMethodCode: input.procurementMethodCode,
      procurementMethodName: input.procurementMethodName,
    }).audience;
  return {
    ...base,
    subcategory: sub.subcategory,
    subcategoryConfidence: sub.subcategory === null ? null : clampConfidence(sub.confidence),
    consultingAudience: audience,
  };
}
