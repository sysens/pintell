import type { CategorySource, TenderCategory } from '@pintell/contracts';

import {
  BODY_CHAR_LIMIT,
  CATEGORY_CONFIDENCE_SATURATION,
  CATEGORY_KEYWORDS,
  GROUP_DECIDES,
  GROUP_HINT_BONUS,
  GROUP_HINTS,
  METHOD_HINT_BONUS,
  METHOD_HINTS,
  NON_CONSULTING_METHODS,
  type ScoredCategory,
} from './category-keywords.js';
import { keywordConfidence, runnerUp, scoreKeywords, topBucket } from './keywords.js';
import { normaliseForKeywords } from './text.js';

/**
 * Tender direction from deterministic keyword rules.
 *
 * Free, instant and offline, and right on the large majority of notices because
 * World Bank descriptions are formulaic ("Procurement of …", "Recruitment of …").
 * The model-based path (packages/ai) is an accuracy upgrade for the notices this
 * cannot settle, never a dependency: with no key the feature still works.
 */
export interface CategoryInput {
  /** The notice's own title (`bid_description`). */
  readonly description?: string | null;
  readonly projectName?: string | null;
  /** The notice body as plain text (see `htmlToText`). */
  readonly noticeText?: string | null;
  readonly procurementMethodCode?: string | null;
  readonly procurementGroup?: string | null;
}

/** Why the chosen direction differs from the keyword winner, when it does. */
export type CategoryOverrule =
  | { readonly kind: 'group'; readonly code: string; readonly keywordWinner: ScoredCategory }
  | { readonly kind: 'method'; readonly code: string; readonly keywordWinner: ScoredCategory };

export interface CategoryGuess {
  readonly category: TenderCategory;
  /** 0..1, of the category returned (never of an overruled one). 0 for `unknown`. */
  readonly confidence: number;
  readonly source: Extract<CategorySource, 'rules'>;
  /** Score of the returned category (0 when a code chose a direction the keywords never voted for). */
  readonly score: number;
  readonly runnerUp: { readonly category: ScoredCategory; readonly score: number } | null;
  readonly overrule: CategoryOverrule | null;
}

function code(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

/**
 * The direction the procurement group allows, where it can speak at all. It
 * codes for three directions of our five: `it` is left alone because computer
 * equipment really is procured as goods (223 mirrored notices reach `it` from a
 * `GO` group), and overruling them would empty a direction vendors subscribe to.
 */
function settleWithGroup(winner: ScoredCategory, group: string): ScoredCategory {
  const decided = GROUP_DECIDES[group];
  if (decided === undefined || winner === decided) {
    return winner;
  }
  const decidable = new Set(Object.values(GROUP_DECIDES));
  return decidable.has(winner) ? decided : winner;
}

function bestExcept(
  scores: Map<ScoredCategory, number>,
  excluded: ScoredCategory,
): ScoredCategory | null {
  const others = new Map([...scores].filter(([category]) => category !== excluded));
  return topBucket(others)?.[0] ?? null;
}

/** Classifies a notice into a direction by the keyword table, method hints and group codes. */
export function classifyCategory(input: CategoryInput): CategoryGuess {
  const primary = normaliseForKeywords(`${input.description ?? ''} ${input.projectName ?? ''}`);
  const body = normaliseForKeywords(input.noticeText ?? '').slice(0, BODY_CHAR_LIMIT);
  const scores = scoreKeywords(CATEGORY_KEYWORDS, primary, body, { phrasesOnlyInBody: false });

  const method = code(input.procurementMethodCode);
  const methodHint = METHOD_HINTS[method];
  if (methodHint !== undefined) {
    scores.set(methodHint, (scores.get(methodHint) ?? 0) + METHOD_HINT_BONUS);
  }
  const group = code(input.procurementGroup);
  const groupHint = GROUP_HINTS[group];
  if (groupHint !== undefined) {
    scores.set(groupHint, (scores.get(groupHint) ?? 0) + GROUP_HINT_BONUS);
  }

  const top = topBucket(scores);
  if (top === null) {
    return {
      category: 'unknown',
      confidence: 0,
      source: 'rules',
      score: 0,
      runnerUp: null,
      overrule: null,
    };
  }

  const [winner] = top;
  let chosen: ScoredCategory | null = settleWithGroup(winner, group);
  let overrule: CategoryOverrule | null =
    chosen === winner ? null : { kind: 'group', code: group, keywordWinner: winner };

  if (
    chosen === 'consulting' &&
    NON_CONSULTING_METHODS.has(method) &&
    GROUP_DECIDES[group] !== 'consulting'
  ) {
    chosen = bestExcept(scores, 'consulting');
    overrule = { kind: 'method', code: method, keywordWinner: winner };
  }

  const second = runnerUp(scores);
  const runner = second === null ? null : { category: second.bucket, score: second.score };
  if (chosen === null) {
    return {
      category: 'unknown',
      confidence: 0,
      source: 'rules',
      score: 0,
      runnerUp: runner,
      overrule,
    };
  }

  const score = scores.get(chosen) ?? 0;
  const total = [...scores.values()].reduce((sum, value) => sum + value, 0);
  return {
    category: chosen,
    confidence: keywordConfidence(score, total, CATEGORY_CONFIDENCE_SATURATION),
    source: 'rules',
    score,
    runnerUp: runner,
    overrule,
  };
}

/**
 * A compact trace for the operator console's `category_rationale` column
 * (`score=12, runner-up supply=6, group CW overruled consulting`). It is a
 * diagnostic for operators, not user-facing copy.
 */
export function describeCategoryGuess(guess: CategoryGuess): string {
  if (guess.category === 'unknown' && guess.overrule === null) {
    return 'no keyword or method signal';
  }
  const parts = [`score=${guess.score}`];
  if (guess.runnerUp !== null) {
    parts.push(`runner-up ${guess.runnerUp.category}=${guess.runnerUp.score}`);
  }
  if (guess.overrule !== null) {
    parts.push(
      `${guess.overrule.kind} ${guess.overrule.code} overruled ${guess.overrule.keywordWinner}`,
    );
  }
  return parts.join(', ');
}

/**
 * Sources the rules may overwrite on a re-run. `manual` is a human decision,
 * `ai` was paid for and read the body, `agent` was decided by reading; a keyword
 * table moving is not a reason to undo any of them.
 */
export function rulesMayOverwrite(source: CategorySource | null): boolean {
  return source === null || source === 'rules';
}

/**
 * Whether a fresh rules verdict should be written over what a notice holds.
 * Losing signal the rules once had is not a reason to throw a direction away:
 * `unknown` is never written over a recorded answer.
 */
export function shouldApplyRulesGuess(
  currentSource: CategorySource | null,
  guess: CategoryGuess,
): boolean {
  return rulesMayOverwrite(currentSource) && guess.category !== 'unknown';
}
