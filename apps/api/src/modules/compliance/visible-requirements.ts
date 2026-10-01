import {
  defaultRequirementGroup,
  type ExcludedCounts,
  REQUIREMENT_GROUPS,
  type RequirementGroup,
} from '@pintell/contracts';
import {
  type AssessableRow,
  type ComplianceDocumentRules,
  selectRequirements,
} from '@pintell/domain/compliance';

import type { StoredRequirement } from './requirements.repository.js';

/** A row a vendor may be shown: verified, not rejected, parsable, read from a counted source. */
export type VisibleRequirement = AssessableRow<StoredRequirement>;

export interface VisibleSelection {
  /** In reading order (importance, then mandatory first, then key). */
  readonly rows: readonly VisibleRequirement[];
  readonly excluded: ExcludedCounts;
}

/**
 * The rows a vendor sees, and why the others are not shown — the domain's
 * `selectRequirements`, the very rule the worker's cached scores apply, so a
 * list's score and the page cannot disagree. Rows awaiting operator review
 * stay in, flagged; the assessment holds them out of every verdict.
 */
export function visibleRequirements(
  rows: readonly StoredRequirement[],
  rules: ComplianceDocumentRules,
): VisibleSelection {
  const selection = selectRequirements(rows, rules);
  return { rows: selection.rows, excluded: selection.excluded };
}

/** Rows in the contract's section order; a section with no rows is omitted. */
export function groupByKey<Row extends { readonly key: string }>(
  rows: readonly Row[],
): { group: RequirementGroup; requirements: Row[] }[] {
  const buckets = new Map<RequirementGroup, Row[]>();
  for (const row of rows) {
    const group = defaultRequirementGroup(row.key);
    const bucket = buckets.get(group);
    if (bucket === undefined) {
      buckets.set(group, [row]);
    } else {
      bucket.push(row);
    }
  }
  return REQUIREMENT_GROUPS.flatMap((group) => {
    const requirements = buckets.get(group);
    return requirements === undefined ? [] : [{ group, requirements }];
  });
}
