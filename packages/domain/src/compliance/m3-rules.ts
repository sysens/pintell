import type { NoticeSource } from '@pintell/contracts';

import type { EvaluationContext } from './evaluate.js';

/** The policies of an assessment besides exchange rates (see `EvaluationContext`). */
export type AssessmentRules = Pick<
  EvaluationContext,
  'requireEvidence' | 'strictValueBasis' | 'referenceYear' | 'referenceDate' | 'bank'
>;

const YEAR_RE = /^(\d{4})-\d{2}-\d{2}$/;

/**
 * The rules every assessment a vendor sees is made by (M3 Notes): a criterion
 * is met only by proven facts, an amount without its basis is never decided by
 * a basis-less figure, and "the last N years" end before the tender's
 * publication year — the reading year, not today, so a verdict does not drift
 * as the calendar turns. A notice without a date is read as of `now`.
 */
export function m3Rules(
  publishedOn: string | null,
  now: Date,
  bank: NoticeSource | null = null,
): AssessmentRules {
  const match = publishedOn === null ? null : YEAR_RE.exec(publishedOn);
  return {
    bank,
    requireEvidence: true,
    strictValueBasis: true,
    referenceYear: match?.[1] === undefined ? now.getUTCFullYear() : Number(match[1]),
    referenceDate: match === null ? now.toISOString().slice(0, 10) : (publishedOn ?? null),
  };
}
