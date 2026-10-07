import type { AppliesTo, Declaration, ExpressionNode } from '@pintell/contracts';

import { combinedSubject, isJointVenture, memberSubject, type Bid } from './bid.js';
import { evaluateNode, type EvaluationContext } from './evaluate.js';
import { kleeneAnd, kleeneOr } from './kleene.js';
import {
  type EvaluationResult,
  type MemberTrace,
  reasonUnder,
  resultOf,
  type TraceNode,
} from './trace.js';

/** The fields of a stored requirement the engine reads. */
export interface EvaluableRequirement {
  readonly key: string;
  /** The label in the reader's language, if the caller resolved one. */
  readonly label?: string | undefined;
  readonly expression: ExpressionNode;
  readonly appliesTo: AppliesTo;
  readonly isMandatory: boolean;
  /**
   * What the tender's own wording leaves open (extraction's ambiguity flags):
   * such a criterion is never decided either way (M3 §3) — the reader asks.
   */
  readonly ambiguityFlags?: readonly string[] | undefined;
  /** Records judged the similar work this criterion asks for (`similarityKey`). */
  readonly similarRecords?: ReadonlySet<string> | undefined;
}

export const NO_FX: EvaluationContext = { fx: null };

/**
 * Whether the tender's wording keeps a criterion open for this bid. Two flags
 * do not: the engine settles an unclear value basis itself by reading both
 * bases (`value_basis_unclear` -> a `value` filter), and how a joint venture is
 * measured cannot matter to a firm bidding alone.
 */
export function isOpenCriterion(flags: readonly string[], jointVenture: boolean): boolean {
  return flags.some(
    (flag) => flag !== 'value_basis_unclear' && (flag !== 'jv_application_unclear' || jointVenture),
  );
}

/**
 * The member a `single` requirement is read against when a joint venture
 * bids: the designated lead, else the first member. The qualification matrix
 * that would say otherwise is in Section III, which a notice rarely carries.
 */
function singleEntityIndex(bid: Bid): number {
  const lead = bid.members.findIndex((member) => member.isLead === true);
  return lead < 0 ? 0 : lead;
}

/**
 * Evaluates a requirement against a whole bid, honouring `appliesTo` — the
 * column of the standard bidding documents' qualification matrix that says
 * who must meet it. For a single-member bid every mode reduces to the same
 * evaluation, so the joint-venture branches only run on an actual JV.
 */
export function evaluateRequirement(
  requirement: EvaluableRequirement,
  bid: Bid,
  outer: EvaluationContext = NO_FX,
): EvaluationResult {
  // A similarity judgement belongs to one criterion; it never carries to another.
  const context: EvaluationContext =
    requirement.similarRecords === undefined
      ? outer
      : { ...outer, similarRecords: requirement.similarRecords };
  const head = {
    kind: 'requirement',
    key: requirement.key,
    label: requirement.label,
    isMandatory: requirement.isMandatory,
    appliesTo: requirement.appliesTo,
  } as const;
  const jointVenture = isJointVenture(bid);
  const facts = {
    referenceYear: context.referenceYear ?? null,
    referenceDate: context.referenceDate ?? null,
    bank: context.bank ?? null,
  };
  const open = isOpenCriterion(requirement.ambiguityFlags ?? [], jointVenture);

  if (!jointVenture || requirement.appliesTo === 'single') {
    const subject = memberSubject(bid, singleEntityIndex(bid), jointVenture, facts);
    const child = evaluateNode(requirement.expression, subject, context);
    return wrap({ ...head, mode: 'single' }, child.verdict, [child], open);
  }

  if (requirement.appliesTo === 'jv_combined') {
    const child = evaluateNode(requirement.expression, combinedSubject(bid, facts), context);
    return wrap({ ...head, mode: 'jv_combined' }, child.verdict, [child], open);
  }

  const members: MemberTrace[] = bid.members.map((member, index) => {
    const subject = memberSubject(bid, index, true, facts);
    const child = evaluateNode(requirement.expression, subject, context);
    return {
      kind: 'member',
      member: index,
      name: member.name,
      verdict: child.verdict,
      unknownReason: reasonUnder(child.verdict, [child]),
      child,
    };
  });
  const verdicts = members.map((member) => member.verdict);
  const verdict = requirement.appliesTo === 'jv_each' ? kleeneAnd(verdicts) : kleeneOr(verdicts);
  return wrap({ ...head, mode: requirement.appliesTo }, verdict, members, open);
}

function wrap(
  head: Omit<Extract<TraceNode, { kind: 'requirement' }>, 'verdict' | 'children' | 'unknownReason'>,
  verdict: EvaluationResult['verdict'],
  children: readonly TraceNode[],
  ambiguous: boolean,
): EvaluationResult {
  if (ambiguous) {
    // The trace still shows what the profile would give; the verdict waits for the answer.
    return resultOf({
      ...head,
      verdict: 'unknown',
      unknownReason: 'ambiguous_criterion',
      children,
    });
  }
  return resultOf({ ...head, verdict, unknownReason: reasonUnder(verdict, children), children });
}

/**
 * A requirement answered by the vendor rather than computed. Used only where
 * the engine left the requirement `unknown` (see `assess`): an answer settles
 * an open question and never overrules a verdict the profile decides — that
 * disagreement is reported as a conflict instead.
 */
export function declaredResult(
  requirement: EvaluableRequirement,
  declared: Declaration,
): EvaluationResult {
  return resultOf({
    kind: 'declaration',
    key: requirement.key,
    label: requirement.label,
    declared,
    verdict: declared === 'yes' ? 'satisfied' : 'failed',
  });
}
