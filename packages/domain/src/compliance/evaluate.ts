import type {
  ComparisonOp,
  CountNode,
  ExistsNode,
  ExpressionNode,
  ProfileRecord,
  RecordFilter,
  ScalarNode,
  UnknownReason,
  Verdict,
} from '@pintell/contracts';

import { ownValue, type Subject } from './bid.js';
import { compareOperands, rangeVerdict, textEquality } from './compare.js';
import { compareBigInt } from './decimal.js';
import { kleeneAnd, kleeneNot, kleeneOr } from './kleene.js';
import type { FxConversion, FxRates } from './money.js';
import { thresholdOperand, toOperand } from './operand.js';
import { matchRecordText } from './record-text.js';
import { firstUnknownReason, type CountTrace, type ScalarTrace, type TraceNode } from './trace.js';

/**
 * The decision engine: a requirement tree evaluated against what a bidder
 * declared. The model never decides eligibility (legacy D5); everything here
 * is ordinary arithmetic over the extracted tree, so a verdict can be
 * recomputed by hand, explained line by line, and reproduced a year later.
 */
export interface EvaluationContext {
  /** Exchange rates for thresholds and declarations in different currencies. */
  readonly fx: FxRates | null;
}

/** Which cause to name when several made a count undecidable: the most actionable first. */
const REASON_PRIORITY: readonly UnknownReason[] = [
  'missing_records',
  'missing_record_fields',
  'currency_mismatch',
  'stale_rate',
  'unit_mismatch',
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
      conversions: [],
    };
  }
  if (lookup.state === 'not_combinable') {
    return { ...base, verdict: 'unknown', declared: null, combinable: false, conversions: [] };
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
  return {
    ...base,
    verdict: comparison.verdict,
    unknownReason: comparison.reason ?? undefined,
    declared: lookup.shown,
    combinable: true,
    conversions: comparison.conversions,
  };
}

interface RecordOutcome {
  readonly verdict: Verdict;
  readonly reasons: readonly UnknownReason[];
  readonly missingFields: readonly string[];
  readonly conversions: readonly FxConversion[];
}

/** Whether one record meets every filter, in three values. */
function matchRecord(
  record: ProfileRecord,
  filters: readonly RecordFilter[],
  context: EvaluationContext,
): RecordOutcome {
  const verdicts: Verdict[] = [];
  const reasons: UnknownReason[] = [];
  const missingFields: string[] = [];
  const conversions: FxConversion[] = [];
  for (const filter of filters) {
    const declared = toOperand(ownValue(record, filter.field));
    if (declared === null) {
      verdicts.push('unknown');
      reasons.push('missing_record_fields');
      missingFields.push(filter.field);
      continue;
    }
    const required = thresholdOperand(filter.value, undefined);
    // Text in a record is read as its field calls for: regions, prose (record-text.ts).
    const comparison =
      declared.type === 'text' && required.type === 'text'
        ? textEquality(filter.op, matchRecordText(filter.field, declared.value, required.value))
        : compareOperands(filter.op, declared, required, { fx: context.fx });
    verdicts.push(comparison.verdict);
    conversions.push(...comparison.conversions);
    if (comparison.verdict === 'unknown' && comparison.reason !== null) {
      reasons.push(comparison.reason);
    }
  }
  // A record with no filters is simply counted; an empty conjunction here is
  // "no condition", not the malformed empty group `kleeneAnd` refuses.
  const verdict = verdicts.length === 0 ? 'satisfied' : kleeneAnd(verdicts);
  return verdict === 'unknown'
    ? { verdict, reasons, missingFields, conversions }
    : { verdict, reasons: [], missingFields: [], conversions };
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
      incomplete: 0,
      missingFields: [],
      conversions: [],
    };
  }
  let matched = 0;
  let incomplete = 0;
  const reasons = new Set<UnknownReason>();
  const missingFields = new Set<string>();
  const conversions: FxConversion[] = [];
  for (const record of lookup.records) {
    const outcome = matchRecord(record, base.where, context);
    conversions.push(...outcome.conversions);
    if (outcome.verdict === 'satisfied') {
      matched += 1;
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
  const target = BigInt(required);
  const verdict = rangeVerdict(
    op,
    compareBigInt(BigInt(matched), target),
    openAbove ? null : compareBigInt(BigInt(matched + incomplete), target),
  );
  return {
    ...base,
    verdict,
    unknownReason: verdict === 'unknown' ? strongestReason(reasons) : undefined,
    records: lookup.records.length,
    matched,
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
      const child = evaluateNode(node.child, subject, context);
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

/** The first cause among `children` when the composite itself is unknown. */
export function reasonUnder(
  verdict: Verdict,
  children: readonly TraceNode[],
): UnknownReason | undefined {
  if (verdict !== 'unknown') {
    return undefined;
  }
  for (const child of children) {
    const reason = firstUnknownReason(child);
    if (reason !== null) {
      return reason;
    }
  }
  return undefined;
}
