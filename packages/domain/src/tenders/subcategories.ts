import type { ConsultingSubcategory, TenderCategory } from '@pintell/contracts';

import { BODY_CHAR_LIMIT } from './category-keywords.js';
import { keywordConfidence, runnerUp, scoreKeywords, topBucket } from './keywords.js';
import {
  SUBCATEGORY_CONFIDENCE_SATURATION,
  SUBCATEGORY_KEYWORDS,
  SUBCATEGORY_MIN_CONFIDENCE,
  type ScoredSubcategory,
} from './subcategory-keywords.js';
import { normaliseForKeywords } from './text.js';

/**
 * Sub-directions inside Consulting.
 *
 * Consulting is the broadest direction and the least useful on its own: a firm
 * supervising road works and a firm auditing accounts both land in it, and
 * neither wants the other's notices. Only Consulting is split — the other
 * directions are already narrow enough to act on.
 */
export interface SubcategoryInput {
  readonly category: TenderCategory;
  readonly description?: string | null;
  readonly projectName?: string | null;
  readonly noticeText?: string | null;
}

export interface SubcategoryGuess {
  /** Null for every direction but `consulting`. */
  readonly subcategory: ConsultingSubcategory | null;
  readonly confidence: number;
  /** Score of the keyword winner, before the weak-signal fallback. */
  readonly score: number;
  /** The keyword winner, kept even when the verdict fell back to `other`. */
  readonly leader: ScoredSubcategory | null;
  readonly runnerUp: { readonly subcategory: ScoredSubcategory; readonly score: number } | null;
  /** True when a winner existed but its confidence was under the threshold. */
  readonly weak: boolean;
}

/** Picks the consulting sub-direction of a notice; null outside Consulting. */
export function classifySubcategory(input: SubcategoryInput): SubcategoryGuess {
  if (input.category !== 'consulting') {
    return {
      subcategory: null,
      confidence: 0,
      score: 0,
      leader: null,
      runnerUp: null,
      weak: false,
    };
  }

  const primary = normaliseForKeywords(`${input.description ?? ''} ${input.projectName ?? ''}`);
  const body = normaliseForKeywords(input.noticeText ?? '').slice(0, BODY_CHAR_LIMIT);
  // A single generic word ("audit", "digital") somewhere in a multi-page body
  // says nothing: every notice repeats the Bank's procurement boilerplate. A
  // bare `procurement` keyword once put 32% of consulting into legal, so only
  // phrases are trusted that deep.
  const scores = scoreKeywords(SUBCATEGORY_KEYWORDS, primary, body, { phrasesOnlyInBody: true });

  const top = topBucket(scores);
  if (top === null) {
    return {
      subcategory: 'other',
      confidence: 0,
      score: 0,
      leader: null,
      runnerUp: null,
      weak: false,
    };
  }

  const [leader, score] = top;
  const total = [...scores.values()].reduce((sum, value) => sum + value, 0);
  const confidence = keywordConfidence(score, total, SUBCATEGORY_CONFIDENCE_SATURATION);
  const second = runnerUp(scores);
  const runner = second === null ? null : { subcategory: second.bucket, score: second.score };
  const weak = confidence < SUBCATEGORY_MIN_CONFIDENCE;

  return {
    subcategory: weak ? 'other' : leader,
    confidence,
    score,
    leader,
    runnerUp: runner,
    weak,
  };
}

/** Operator-console trace in the legacy `score=…, runner-up …` form. */
export function describeSubcategoryGuess(guess: SubcategoryGuess): string {
  if (guess.leader === null) {
    return guess.subcategory === null ? 'not consulting' : 'no sub-direction keyword matched';
  }
  const parts = [`score=${guess.score}`];
  if (guess.runnerUp !== null) {
    parts.push(`runner-up ${guess.runnerUp.subcategory}=${guess.runnerUp.score}`);
  }
  const trace = parts.join(', ');
  return guess.weak ? `weak signal (${trace})` : trace;
}
