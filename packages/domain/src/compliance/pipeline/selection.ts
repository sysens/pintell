import type { DocumentKind, ExpressionNode, ReviewStatus } from '@pintell/contracts';

import { validateExpression } from '../validate.js';
import { selectDisplayRequirements, type StoredRequirementRow } from './display.js';
import { complianceDocumentRank, type ComplianceDocumentRules } from './layers.js';

/** A stored requirement as both the live assessment and the cached score read it. */
export interface CandidateRequirement extends StoredRequirementRow {
  readonly reviewStatus: ReviewStatus;
  readonly evidenceQuote: string;
  /** The kind of the document it was read from as the notice links it; null for the notice body. */
  readonly sourceKind: DocumentKind | null;
}

/** A row that may take part in an assessment, its stored tree re-validated. */
export type AssessableRow<R extends CandidateRequirement> = R & {
  readonly grounding: 'verified';
  readonly reviewStatus: Exclude<ReviewStatus, 'rejected'>;
  readonly expression: ExpressionNode;
};

export interface RequirementExclusions {
  /** Quote not verified (`not_found`, never checked), blank, or a tree that no longer parses. */
  readonly notFound: number;
  readonly superseded: number;
  /** Rejected by an operator. */
  readonly rejected: number;
  /** Quote found, a number of the criterion not in it. */
  readonly valueMismatch: number;
}

export interface RequirementSelection<R extends CandidateRequirement> {
  /** In reading order (importance, then mandatory first, then key). */
  readonly rows: readonly AssessableRow<R>[];
  readonly excluded: RequirementExclusions;
}

/**
 * The one rule for which stored requirements an assessment reads, shared by
 * the API (a live assessment) and the worker (the cached score), so the two
 * cannot diverge:
 *
 * - an operator-rejected row is withheld and counted `rejected`; it never
 *   supersedes anything, because an operator has said it is wrong;
 * - a row read from a document the compliance rules leave out (an RFP section
 *   with `RFP_IN_TOR_COMPLIANCE` off) is not read at all;
 * - a row whose quote or numbers were not verified, whose quote is blank or
 *   whose stored tree no longer passes the schema is withheld and counted — a
 *   row nobody can show is not allowed to hide an older row that can;
 * - of the rest, the display rule keeps the preferred reading per key.
 *
 * Rows awaiting review stay in: they are shown, flagged, and the assessment
 * holds them out of every verdict (`isAwaitingReview`).
 */
export function selectRequirements<R extends CandidateRequirement>(
  rows: readonly R[],
  rules: ComplianceDocumentRules,
): RequirementSelection<R> {
  let rejected = 0;
  let notFound = 0;
  let valueMismatch = 0;
  const candidates: AssessableRow<R>[] = [];
  for (const row of rows) {
    if (row.reviewStatus === 'rejected') {
      rejected += 1;
      continue;
    }
    if (row.sourceKind !== null && complianceDocumentRank(row.sourceKind, rules) === null) {
      continue;
    }
    if (row.grounding === 'value_mismatch') {
      valueMismatch += 1;
      continue;
    }
    const expression = validateExpression(row.expression);
    if (row.grounding !== 'verified' || row.evidenceQuote.trim() === '' || !expression.ok) {
      notFound += 1;
      continue;
    }
    candidates.push({
      ...row,
      grounding: 'verified',
      reviewStatus: row.reviewStatus,
      expression: expression.value,
    });
  }
  const selection = selectDisplayRequirements(candidates);
  return {
    rows: selection.rows,
    excluded: { notFound, superseded: selection.superseded, rejected, valueMismatch },
  };
}

/** Extracted with low confidence and not yet approved: shown flagged, counted nowhere. */
export function isAwaitingReview(row: { readonly reviewStatus: ReviewStatus }): boolean {
  return row.reviewStatus === 'pending';
}
