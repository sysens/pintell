import type {
  AppliesTo,
  ComparableValue,
  ComparisonOp,
  Declaration,
  Money,
  RecordFilter,
  UnknownReason,
  Verdict,
} from '@pintell/contracts';

import type { FxConversion } from './money.js';

/**
 * Why a node produced its verdict — as data, not sentences.
 *
 * Built on every evaluation, because the explanation is a product
 * requirement rather than a debugging aid: a bidder told "you do not qualify"
 * without the working does not trust the answer, and an operator cannot check
 * a verdict they cannot see. Every field is structured so the interface can
 * render it in the reader's language; `explainTrace` is only an English
 * fallback for logs and the operator console.
 */

/** What a bidder declared for a scalar, as it entered the comparison. */
export type DeclaredValue =
  | {
      readonly kind: 'single';
      readonly value: number | string | boolean | Money | string[];
    }
  | {
      /** A joint venture's members pooled: plain numbers summed, money summed per currency. */
      readonly kind: 'combined';
      readonly unitless: number | null;
      readonly money: readonly Money[];
    };

interface TraceBase {
  readonly verdict: Verdict;
  /** Set on every `unknown` node the engine can name a cause for. */
  readonly unknownReason?: UnknownReason | undefined;
}

export interface ScalarTrace extends TraceBase {
  readonly kind: 'scalar';
  readonly key: string;
  readonly label?: string | undefined;
  readonly op: ComparisonOp;
  readonly required: ComparableValue;
  readonly unit?: string | undefined;
  /** Null when nothing was declared. */
  readonly declared: DeclaredValue | null;
  /** False when joint-venture members declared values that cannot be pooled (yes/no, text). */
  readonly combinable: boolean;
  /** Backed by an evidence document (or a declaration the tender asks for), not only claimed. */
  readonly verified: boolean;
  /** Joint-venture members (by index) that have not declared this value. */
  readonly missingMembers: readonly number[];
  readonly conversions: readonly FxConversion[];
}

export interface CountTrace extends TraceBase {
  readonly kind: 'count' | 'exists';
  readonly entity: string;
  readonly label?: string | undefined;
  readonly op: ComparisonOp;
  readonly required: number;
  readonly where: readonly RecordFilter[];
  /** Records considered, or null when the collection was never declared. */
  readonly records: number | null;
  /** Records that met every filter. */
  readonly matched: number;
  /** Of those, records with no evidence document: claimed, so they cannot carry the count. */
  readonly unverified: number;
  /** Records the filters could not decide (a blank field, an unconvertible currency). */
  readonly incomplete: number;
  /** Filter fields blank on at least one undecided record — what the bidder must fill in. */
  readonly missingFields: readonly string[];
  /** Joint-venture members (by index) that have not declared this collection. */
  readonly missingMembers: readonly number[];
  readonly conversions: readonly FxConversion[];
}

export interface GroupTrace extends TraceBase {
  readonly kind: 'all' | 'any';
  readonly label?: string | undefined;
  readonly children: readonly TraceNode[];
}

export interface NotTrace extends TraceBase {
  readonly kind: 'not';
  readonly label?: string | undefined;
  readonly child: TraceNode;
}

/** One joint-venture member's own evaluation, under `jv_each` or `jv_at_least_one`. */
export interface MemberTrace extends TraceBase {
  readonly kind: 'member';
  readonly member: number;
  readonly name?: string | undefined;
  readonly child: TraceNode;
}

/** How a requirement's `appliesTo` was actually applied to this bid. */
export type EvaluationMode = AppliesTo;

export interface RequirementTrace extends TraceBase {
  readonly kind: 'requirement';
  readonly key: string;
  readonly label?: string | undefined;
  readonly isMandatory: boolean;
  readonly appliesTo: AppliesTo;
  /** `single` whenever the bid has one member, whatever `appliesTo` says. */
  readonly mode: EvaluationMode;
  readonly children: readonly TraceNode[];
}

/**
 * The vendor's own yes/no, standing in for the engine's verdict. A separate
 * kind rather than a computed node, so "you told us" is never presented as
 * "we computed this from your profile" — only the first is a statement the
 * bidder will have to stand behind at submission.
 */
export interface DeclarationTrace extends TraceBase {
  readonly kind: 'declaration';
  readonly key: string;
  readonly label?: string | undefined;
  readonly declared: Declaration;
}

export type TraceNode =
  | ScalarTrace
  | CountTrace
  | GroupTrace
  | NotTrace
  | MemberTrace
  | RequirementTrace
  | DeclarationTrace;

export interface EvaluationResult {
  readonly verdict: Verdict;
  readonly trace: TraceNode;
  /** The first cause found under an `unknown` verdict, depth first. */
  readonly unknownReason: UnknownReason | null;
}

/** The children an `unknown` verdict may have come from. */
export function traceChildren(node: TraceNode): readonly TraceNode[] {
  switch (node.kind) {
    case 'all':
    case 'any':
    case 'requirement':
      return node.children;
    case 'not':
    case 'member':
      return [node.child];
    case 'scalar':
    case 'count':
    case 'exists':
    case 'declaration':
      return [];
  }
}

/** The first reason under an unknown node, looking only through unknown descendants. */
export function firstUnknownReason(node: TraceNode): UnknownReason | null {
  if (node.verdict !== 'unknown') {
    return null;
  }
  if (node.unknownReason !== undefined) {
    return node.unknownReason;
  }
  for (const child of traceChildren(node)) {
    const reason = firstUnknownReason(child);
    if (reason !== null) {
      return reason;
    }
  }
  return null;
}

export function resultOf(trace: TraceNode): EvaluationResult {
  return { verdict: trace.verdict, trace, unknownReason: firstUnknownReason(trace) };
}

/** Whether a verdict rests on a declared value no document backs. */
export function restsOnClaims(node: TraceNode): boolean {
  switch (node.kind) {
    case 'scalar':
      return !node.verified;
    case 'all':
    case 'any':
      return node.children.some(restsOnClaims);
    case 'not':
      return restsOnClaims(node.child);
    // A record's absence needs no document; members and requirements never sit under a `not`.
    case 'count':
    case 'exists':
    case 'declaration':
    case 'member':
    case 'requirement':
      return false;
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
