import type {
  ComparisonOp,
  CountNode,
  ExistsNode,
  ExpressionNode,
  NoticeSource,
  ScalarNode,
  UnknownReason,
} from '@pintell/contracts';

import type { Subject } from './bid.js';
import { compareOperands, rangeVerdict } from './compare.js';
import { compareBigInt } from './decimal.js';
import { isVerifiedRecord } from './facts.js';
import { kleeneAnd, kleeneNot, kleeneOr } from './kleene.js';
import type { FxConversion, FxRates } from './money.js';
import { thresholdOperand } from './operand.js';
import { matchRecord } from './record-match.js';
import {
  type CountTrace,
  reasonUnder,
  restsOnClaims,
  type ScalarTrace,
  type TraceNode,
} from './trace.js';

/**
 * The decision engine: a requirement tree evaluated against what a bidder
 * declared. The model never decides eligibility (legacy D5); everything here
 * is ordinary arithmetic over the extracted tree, so a verdict can be
 * recomputed by hand, explained line by line, and reproduced a year later.
 */
export interface EvaluationContext {
  /** Exchange rates for thresholds and declarations in different currencies. */
  readonly fx: FxRates | null;
  /**
   * M3 §5: a criterion is met only by facts an evidence document backs; one
   * met by claims alone stays open (`unverified_evidence`). Facts below a
   * threshold still fail — the bidder's own figure is reason enough.
   */
  readonly requireEvidence?: boolean | undefined;
  /**
   * M3 §3: an amount whose basis the criterion does not state (`value`) is
   * decided only by the project's two bases; a record holding nothing but the
   * old basis-less figure cannot settle it. Off, that figure is compared as is.
   */
  readonly strictValueBasis?: boolean | undefined;
  /** The tender's publication year: derived facts ("the last three years") end before it. */
  readonly referenceYear?: number | null | undefined;
  /** The tender's publication date (`YYYY-MM-DD`): whole years in operation count to it. */
  readonly referenceDate?: string | null | undefined;
  /** The bank whose membership rule decides a nationality criterion. */
  readonly bank?: NoticeSource | null | undefined;
  /**
   * Records (`similarityKey`) a reader judged to be the similar work this
   * criterion asks for (M3 §4.3, the AI similarity check). Such a judgement
   * only ever settles an open text question in the record's favour: a "not
   * similar" is never recorded here, so it never fails anyone.
   */
  readonly similarRecords?: ReadonlySet<string> | undefined;
}

/** Which cause to name when several made a count undecidable: the most actionable first. */
const REASON_PRIORITY: readonly UnknownReason[] = [
  'missing_records',
  'missing_record_fields',
  'unverified_evidence',
  'stale_fact',
  'value_basis_unclear',
  'currency_mismatch',
  'stale_rate',
  'unit_mismatch',
  'similarity_undecided',
  'missing_value',
];

function strongestReason(reasons: ReadonlySet<UnknownReason>): UnknownReason | undefined {
  return REASON_PRIORITY.find((reason) => reasons.has(reason));
}

function evaluateScalar(
  node: ScalarNode,
  subject: Subject,
  context: EvaluationContext,
): ScalarTrace {
  const lookup = subject.scalar(node.key);
  const base = {
    kind: 'scalar',
    key: node.key,
    label: node.label,
    op: node.op,
    required: node.value,
    unit: node.unit,
    missingMembers: lookup.missingMembers,
  } as const;
  if (lookup.state === 'undeclared') {
    return {
      ...base,
      verdict: 'unknown',
      unknownReason: 'missing_value',
      declared: null,
      combinable: true,
      verified: false,
      conversions: [],
    };
  }
  if (lookup.state === 'not_combinable') {
    return {
      ...base,
      verdict: 'unknown',
      declared: null,
      combinable: false,
      verified: false,
      conversions: [],
    };
  }
  const comparison = compareOperands(
    node.op,
    lookup.operand,
    thresholdOperand(node.value, node.unit),
    {
      fx: context.fx,
      unit: node.unit,
      openAbove: lookup.missingMembers.length > 0,
    },
  );
  const claimedOnly =
    context.requireEvidence === true && comparison.verdict === 'satisfied' && !lookup.verified;
  return {
    ...base,
    verdict: claimedOnly ? 'unknown' : comparison.verdict,
    unknownReason: claimedOnly ? 'unverified_evidence' : (comparison.reason ?? undefined),
    declared: lookup.shown,
    combinable: true,
    verified: lookup.verified,
    conversions: comparison.conversions,
  };
}

function uniqueConversions(conversions: readonly FxConversion[]): FxConversion[] {
  const seen = new Map<string, FxConversion>();
  for (const conversion of conversions) {
    seen.set(`${conversion.from}>${conversion.to}`, conversion);
  }
  return [...seen.values()];
}

/**
 * Counts the records matching every filter, then compares the count.
 *
 * A record the filters cannot decide — a blank field, a value in a currency
 * with no rate — is not counted and not held against the bidder: the count is
 * a range from the records that matched to the records that might have, and
 * only a verdict true across that whole range is definite. The legacy engine
 * applied this only to shortfalls, so "no more than two" could pass with five
 * undecided records in hand; the range covers both directions.
 */
function evaluateCount(
  node: CountNode | ExistsNode,
  op: ComparisonOp,
  required: number,
  subject: Subject,
  context: EvaluationContext,
): CountTrace {
  const lookup = subject.collection(node.entity);
  // A "similar" judgement only ever helps reach "at least N"; under "at most"
  // or "exactly" it would count against the firm, so it is not read there.
  const judged: EvaluationContext =
    op === '>=' || op === '>' ? context : { ...context, similarRecords: undefined };
  const base = {
    kind: node.kind,
    entity: node.entity,
    label: node.label,
    op,
    required,
    where: node.where ?? [],
    missingMembers: lookup.missingMembers,
  } as const;
  if (lookup.state === 'undeclared') {
    return {
      ...base,
      verdict: 'unknown',
      unknownReason: 'missing_records',
      records: null,
      matched: 0,
      unverified: 0,
      incomplete: 0,
      missingFields: [],
      conversions: [],
    };
  }
  let matched = 0;
  let verifiedMatched = 0;
  let incomplete = 0;
  const reasons = new Set<UnknownReason>();
  const missingFields = new Set<string>();
  const conversions: FxConversion[] = [];
  for (const record of lookup.records) {
    const outcome = matchRecord(record, base.where, judged);
    conversions.push(...outcome.conversions);
    if (outcome.verdict === 'satisfied') {
      matched += 1;
      verifiedMatched += isVerifiedRecord(record) ? 1 : 0;
    } else if (outcome.verdict === 'unknown') {
      incomplete += 1;
      outcome.reasons.forEach((reason) => reasons.add(reason));
      outcome.missingFields.forEach((field) => missingFields.add(field));
    }
  }
  // Members that declared nothing may still hold qualifying records.
  const openAbove = lookup.missingMembers.length > 0;
  if (openAbove) {
    reasons.add('missing_records');
  }
  // Claimed records may be all the bid has: they can carry it only once proven.
  const proven = context.requireEvidence === true ? verifiedMatched : matched;
  // Matches the verdict could not count for want of a document; none when claims count.
  const unverified = matched - proven;
  const target = BigInt(required);
  const verdict = rangeVerdict(
    op,
    compareBigInt(BigInt(proven), target),
    openAbove ? null : compareBigInt(BigInt(matched + incomplete), target),
  );
  if (verdict === 'unknown' && proven < matched) {
    reasons.add('unverified_evidence');
  }
  return {
    ...base,
    verdict,
    unknownReason: verdict === 'unknown' ? strongestReason(reasons) : undefined,
    records: lookup.records.length,
    matched,
    unverified,
    incomplete,
    missingFields: [...missingFields].sort(),
    conversions: uniqueConversions(conversions),
  };
}

/** Evaluates one expression node against a subject, producing its trace. */
export function evaluateNode(
  node: ExpressionNode,
  subject: Subject,
  context: EvaluationContext,
): TraceNode {
  switch (node.kind) {
    case 'scalar':
      return evaluateScalar(node, subject, context);
    case 'count':
      return evaluateCount(node, node.op, node.value, subject, context);
    case 'exists':
      // `exists` is `count >= 1`, and reads as that in the trace.
      return evaluateCount(node, '>=', 1, subject, context);
    case 'all':
    case 'any': {
      const children = node.children.map((child) => evaluateNode(child, subject, context));
      const verdicts = children.map((child) => child.verdict);
      const verdict = node.kind === 'all' ? kleeneAnd(verdicts) : kleeneOr(verdicts);
      return {
        kind: node.kind,
        verdict,
        label: node.label,
        children,
        unknownReason: reasonUnder(verdict, children),
      };
    }
    case 'not': {
      // Under "not", a "similar" judgement would argue against the firm: unread.
      const child = evaluateNode(node.child, subject, { ...context, similarRecords: undefined });
      // A claim that fails the inner test would pass the negation: a pass resting
      // on an unproven figure is still a claim (M3 §5), so it stays open.
      if (context.requireEvidence === true && child.verdict === 'failed' && restsOnClaims(child)) {
        return {
          kind: 'not',
          verdict: 'unknown',
          label: node.label,
          child,
          unknownReason: 'unverified_evidence',
        };
      }
      const verdict = kleeneNot(child.verdict);
      return {
        kind: 'not',
        verdict,
        label: node.label,
        child,
        unknownReason: reasonUnder(verdict, [child]),
      };
    }
  }
}
