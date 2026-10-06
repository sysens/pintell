import type {
  AssessmentStatus,
  Declaration,
  NotApplicableReason,
  RequirementStanding,
  Verdict,
} from '@pintell/contracts';

import { notApplicableReason, type BidderContext } from './applicability.js';
import type { Bid } from './bid.js';
import type { AssessmentRules } from './m3-rules.js';
import type { FxRates } from './money.js';
import { declaredResult, evaluateRequirement, type EvaluableRequirement } from './requirement.js';
import { scoreRows, type ReadinessScore } from './scoring.js';
import type { EvaluationResult } from './trace.js';

/** A stored requirement row, as the assessment reads it. */
export interface AssessableRequirement extends EvaluableRequirement {
  /** The row id. Declarations are passed keyed by it, never by `key` (see `assess`). */
  readonly id: string;
  /** Orders and weights the readiness score; never an input to a verdict (legacy D28). */
  readonly importance?: string | null | undefined;
  /** Extracted with low confidence and not yet approved: shown, never counted (TZ §2.4). */
  readonly awaitingReview?: boolean | undefined;
}

export interface AssessedRequirement<R extends AssessableRequirement = AssessableRequirement> {
  readonly requirement: R;
  readonly result: EvaluationResult;
  /** What the profile alone decides — `unknown` whenever a declaration settled the row. */
  readonly engineVerdict: Verdict;
  /** Whether the verdict was computed or is the vendor's own answer. */
  readonly decidedBy: 'engine' | 'declaration';
  readonly declared: Declaration | null;
  /** The answer contradicts a verdict the engine reached; the engine's verdict stands. */
  readonly conflict: boolean;
  /** Only `counted` rows reach the status, the blockers, the coverage and the score. */
  readonly standing: RequirementStanding;
  readonly notApplicableReason: NotApplicableReason | null;
}

export interface Assessment<R extends AssessableRequirement = AssessableRequirement> {
  /** In the order the requirements were given, every standing included. */
  readonly results: readonly AssessedRequirement<R>[];
  readonly status: AssessmentStatus;
  /**
   * The technical task's `hard_eligibility_pass`, with a third state: null
   * while a mandatory requirement is still unknown. "We do not know yet" is
   * never rounded down to "no".
   */
  readonly hardEligibilityPass: boolean | null;
  /** Share of counted requirements with a definite verdict, to three decimals. */
  readonly coverage: number;
  /** Mandatory requirements the bid demonstrably fails. */
  readonly blockers: readonly AssessedRequirement<R>[];
  /** Requirements waiting on something the bidder has not declared. */
  readonly unknowns: readonly AssessedRequirement<R>[];
  /** Answers that contradict the engine. */
  readonly conflicts: readonly AssessedRequirement<R>[];
  /** Some counted verdict is the vendor's own answer: the result is self-declared. */
  readonly selfDeclared: boolean;
  readonly score: ReadinessScore;
}

export interface AssessOptions {
  /** The vendor's own answers, by requirement row id. Absent means unanswered, not "no". */
  readonly declarations?: ReadonlyMap<string, Declaration> | undefined;
  readonly fx?: FxRates | null | undefined;
  /** Whom the notice invites and who bids; without it every criterion applies. */
  readonly bidder?: BidderContext | null | undefined;
  /** Evidence, value-basis and reference-year policies (`m3Rules`); off when omitted. */
  readonly rules?: AssessmentRules | undefined;
}

function isCounted(entry: AssessedRequirement): boolean {
  return entry.standing === 'counted';
}

/**
 * The four states the interface renders. `unrated` is the honest one: nothing
 * was extracted (or nothing that counts), so no claim about the bidder is made.
 */
export function assessmentStatus(results: readonly AssessedRequirement[]): AssessmentStatus {
  const counted = results.filter(isCounted);
  if (counted.length === 0) {
    return 'unrated';
  }
  if (counted.some(isBlocker)) {
    return 'blocked';
  }
  return counted.some(isOpenGate) ? 'incomplete' : 'eligible';
}

function isBlocker(entry: AssessedRequirement): boolean {
  return isCounted(entry) && entry.requirement.isMandatory && entry.result.verdict === 'failed';
}

function isOpenGate(entry: AssessedRequirement): boolean {
  return isCounted(entry) && entry.requirement.isMandatory && entry.result.verdict === 'unknown';
}

function standingOf(
  requirement: AssessableRequirement,
  reason: NotApplicableReason | null,
): RequirementStanding {
  if (reason !== null) {
    return 'not_applicable';
  }
  return requirement.awaitingReview === true ? 'awaiting_review' : 'counted';
}

/**
 * One requirement: the engine first; the vendor's answer only where the
 * engine could not decide. A yes/no is the vendor's word about one criterion,
 * the profile is their word about the facts behind it — and when the facts
 * decide, a switch must not overrule them (a stale "yes" would otherwise pass
 * a turnover the profile shows is short). A disagreeing answer is kept and
 * reported as a conflict, so the vendor corrects one or the other.
 */
function assessOne<R extends AssessableRequirement>(
  requirement: R,
  bid: Bid,
  options: AssessOptions,
): AssessedRequirement<R> {
  const engine = evaluateRequirement(requirement, bid, {
    fx: options.fx ?? null,
    ...options.rules,
  });
  const declared = options.declarations?.get(requirement.id) ?? null;
  const reason = notApplicableReason(requirement, options.bidder);
  const base = { requirement, declared, notApplicableReason: reason };
  const standing = standingOf(requirement, reason);
  if (declared !== null && engine.verdict === 'unknown') {
    return {
      ...base,
      result: declaredResult(requirement, declared),
      engineVerdict: 'unknown',
      decidedBy: 'declaration',
      conflict: false,
      standing,
    };
  }
  const conflict = declared !== null && (declared === 'yes') !== (engine.verdict === 'satisfied');
  return {
    ...base,
    result: engine,
    engineVerdict: engine.verdict,
    decidedBy: 'engine',
    conflict,
    standing,
  };
}

/**
 * Every requirement of one tender, evaluated against one bid.
 *
 * Declarations are keyed by requirement **row id**, not by `key`: two
 * extraction layers can produce the same key as two rows, and the vendor saw
 * and answered two questions. (The legacy engine made the same point with
 * positional answers, which break the moment a list is filtered.)
 */
export function assess<R extends AssessableRequirement>(
  requirements: readonly R[],
  bid: Bid,
  options: AssessOptions = {},
): Assessment<R> {
  return summarise(requirements.map((requirement) => assessOne(requirement, bid, options)));
}

/** Status, coverage, blockers and score for results already computed; only counted rows weigh. */
export function summarise<R extends AssessableRequirement>(
  results: readonly AssessedRequirement<R>[],
): Assessment<R> {
  const counted = results.filter(isCounted);
  const blockers = counted.filter(isBlocker);
  const unknowns = counted.filter((entry) => entry.result.verdict === 'unknown');
  const settled = counted.length - unknowns.length;
  let hardEligibilityPass: boolean | null = true;
  if (blockers.length > 0) {
    hardEligibilityPass = false;
  } else if (unknowns.some(isOpenGate)) {
    hardEligibilityPass = null;
  }
  return {
    results,
    status: assessmentStatus(results),
    hardEligibilityPass,
    coverage: counted.length === 0 ? 0 : Math.round((settled / counted.length) * 1000) / 1000,
    blockers,
    unknowns,
    conflicts: results.filter((entry) => entry.conflict),
    selfDeclared: counted.some((entry) => entry.decidedBy === 'declaration'),
    score: scoreRows(
      counted.map((entry) => ({
        importance: entry.requirement.importance,
        verdict: entry.result.verdict,
        isMandatory: entry.requirement.isMandatory,
      })),
    ),
  };
}
