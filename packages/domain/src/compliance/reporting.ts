import {
  IMPORTANCE_LEVELS,
  type AppliesTo,
  type AssessmentStatus,
  type Declaration,
  type Importance,
  type NotApplicableReason,
  type RequirementStanding,
  type UnknownReason,
  type Verdict,
} from '@pintell/contracts';

import type { AssessableRequirement, AssessedRequirement, Assessment } from './assessment.js';
import { isJointVenture, type Bid } from './bid.js';
import { missingInputs, type MissingInput } from './missing-inputs.js';
import type { ReadinessScore } from './scoring.js';
import type { TraceNode } from './trace.js';

/**
 * An assessment as JSON: the verdict and everything needed to re-check it.
 *
 * A response carrying only `{ eligible: false }` would break the claim that a
 * verdict is verifiable, so every requirement goes out with its trace and,
 * when unknown, the inputs that would decide it. Nothing is coerced:
 * `hardEligibilityPass` is `true`, `false` or `null`, and an unknown is never
 * counted among the failures at any level of the payload. Everything the
 * stored row carries (label, quote, source document, grounding) is joined in
 * by the API by `id`; the engine has no business knowing it.
 */

export interface RequirementPayload {
  readonly id: string;
  readonly key: string;
  readonly verdict: Verdict;
  readonly unknownReason: UnknownReason | null;
  /** "Because you told us" is never presented as computed from evidence. */
  readonly decidedBy: 'engine' | 'declaration';
  /** The vendor's own answer — the switch position. Null is "not answered", not "no". */
  readonly declared: Declaration | null;
  /** What the profile alone decides; `unknown` wherever the answer settled the row. */
  readonly engineVerdict: Verdict;
  /** The answer contradicts the engine's verdict, which stands. */
  readonly conflict: boolean;
  /** Only `counted` rows reach the status and the score. */
  readonly standing: RequirementStanding;
  readonly notApplicableReason: NotApplicableReason | null;
  readonly isMandatory: boolean;
  readonly appliesTo: AppliesTo;
  /** The level the document gave it, or null when nobody judged it (weighted as medium). */
  readonly importance: Importance | null;
  readonly trace: TraceNode;
  /** Filled for `unknown` only: on a settled verdict the question has been answered. */
  readonly missing: readonly MissingInput[];
}

/** Rows that existed but took no part, so a thin assessment never looks complete. */
export interface ExcludedCounts {
  /** Quote not found in its source — an extraction error, withheld and counted. */
  readonly notFound: number;
  /** Quote found, a number of the criterion not in it — withheld and counted. */
  readonly valueMismatch: number;
  /** Restatements of a criterion a newer or deeper row already covers. */
  readonly superseded: number;
  /** Stored rows that no longer pass the expression schema. */
  readonly unparsable: number;
}

export interface ScorePayload extends Omit<ReadinessScore, 'score' | 'ceiling'> {
  /** Rounded to four decimals; the counts beside it let anyone redo the division. */
  readonly score: number;
  readonly ceiling: number;
}

export interface AssessmentPayload {
  readonly status: AssessmentStatus;
  readonly hardEligibilityPass: boolean | null;
  readonly coverage: number;
  /** Weighted readiness, beside the verdict and never instead of it. */
  readonly score: ScorePayload;
  readonly counts: {
    /** Counted rows only: `satisfied + failed + unknown`. */
    readonly total: number;
    readonly satisfied: number;
    readonly failed: number;
    readonly unknown: number;
    /** Mandatory failures only; a failed preference blocks nobody. */
    readonly blockers: number;
    readonly notApplicable: number;
    readonly awaitingReview: number;
    /** Counted rows settled by the vendor's own answer. */
    readonly selfDeclared: number;
    readonly conflicts: number;
  };
  /** The status or the score rests on the vendor's own answers. */
  readonly selfDeclared: boolean;
  readonly isJointVenture: boolean;
  readonly requirements: readonly RequirementPayload[];
  readonly excluded: ExcludedCounts;
}

export const NO_EXCLUSIONS: ExcludedCounts = {
  notFound: 0,
  valueMismatch: 0,
  superseded: 0,
  unparsable: 0,
};

function judgedImportance(value: string | null | undefined): Importance | null {
  const level = (value ?? '').trim().toLowerCase();
  return IMPORTANCE_LEVELS.find((known) => known === level) ?? null;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function requirementPayload(entry: AssessedRequirement): RequirementPayload {
  const { requirement, result } = entry;
  return {
    id: requirement.id,
    key: requirement.key,
    verdict: result.verdict,
    unknownReason: result.unknownReason,
    decidedBy: entry.decidedBy,
    declared: entry.declared,
    engineVerdict: entry.engineVerdict,
    conflict: entry.conflict,
    standing: entry.standing,
    notApplicableReason: entry.notApplicableReason,
    isMandatory: requirement.isMandatory,
    appliesTo: requirement.appliesTo,
    importance: judgedImportance(requirement.importance),
    trace: result.trace,
    missing: result.verdict === 'unknown' ? missingInputs(result.trace) : [],
  };
}

export function assessmentPayload<R extends AssessableRequirement>(
  assessment: Assessment<R>,
  bid: Bid,
  excluded: ExcludedCounts = NO_EXCLUSIONS,
): AssessmentPayload {
  const counted = assessment.results.filter((entry) => entry.standing === 'counted');
  const verdicts = counted.map((entry) => entry.result.verdict);
  const count = (verdict: Verdict): number => verdicts.filter((item) => item === verdict).length;
  const standing = (value: RequirementStanding): number =>
    assessment.results.filter((entry) => entry.standing === value).length;
  return {
    status: assessment.status,
    hardEligibilityPass: assessment.hardEligibilityPass,
    coverage: assessment.coverage,
    score: {
      ...assessment.score,
      score: round4(assessment.score.score),
      ceiling: round4(assessment.score.ceiling),
    },
    counts: {
      total: verdicts.length,
      satisfied: count('satisfied'),
      failed: count('failed'),
      unknown: count('unknown'),
      blockers: assessment.blockers.length,
      notApplicable: standing('not_applicable'),
      awaitingReview: standing('awaiting_review'),
      selfDeclared: counted.filter((entry) => entry.decidedBy === 'declaration').length,
      conflicts: assessment.conflicts.length,
    },
    selfDeclared: assessment.selfDeclared,
    isJointVenture: isJointVenture(bid),
    requirements: assessment.results.map(requirementPayload),
    excluded,
  };
}
