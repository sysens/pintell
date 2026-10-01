import type { ExpressionNode, ExtractionLayer, Grounding } from '@pintell/contracts';

import { foldCase } from '../../text/fold.js';
import { criterionFingerprint } from '../fingerprint.js';
import { isUsable } from '../grounding.js';
import { importanceLevel } from '../scoring.js';

/**
 * Which stored rows a vendor is shown.
 *
 * A clean re-read of a layer replaces that layer's earlier public rows, but
 * rows of layers a pass did not repeat stay, and so do an organization's
 * upload rows — so a notice still holds restatements: the rules' reading of
 * the notice beside the Terms of Reference's reading of the same criterion, or
 * an older pass's row beside a newer one. The read path collapses them per
 * key: a document's reading first (it carries the joint-venture rule and the
 * alternatives the notice leaves out), then the newest run, then the deepest
 * layer. Every row of that one reading is kept — several criteria may share a
 * key — once per criterion. This picks rows; it never merges two extractions
 * into a third.
 */

export interface StoredRow {
  readonly layer: ExtractionLayer;
  readonly runCreatedAt: Date;
  readonly grounding: Grounding;
  readonly isMandatory: boolean;
}

export interface StoredRequirementRow extends StoredRow {
  readonly key: string;
  readonly importance: string | null;
  readonly expression: ExpressionNode;
}

export interface StoredPositionRow extends StoredRow {
  readonly title: string;
}

export interface DisplaySelection<R> {
  readonly rows: readonly R[];
  /** Withheld because the quote was not in the source — counted, never described further. */
  readonly notFound: number;
  /** Withheld because a number of the criterion was not in its quote. */
  readonly valueMismatch: number;
  /** Restatements a preferred reading covers. */
  readonly superseded: number;
}

const LAYER_DEPTH: Readonly<Record<ExtractionLayer, number>> = { L1: 1, L2: 2, L3: 3 };

/** Documents over the notice body: 1 for a document reading, 0 for the notice. */
const SOURCE_RANK: Readonly<Record<ExtractionLayer, number>> = { L1: 0, L2: 0, L3: 1 };

const IMPORTANCE_RANK = { high: 0, medium: 1, low: 2 } as const;

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function preferred(left: StoredRow, right: StoredRow): number {
  return (
    SOURCE_RANK[right.layer] - SOURCE_RANK[left.layer] ||
    right.runCreatedAt.getTime() - left.runCreatedAt.getTime() ||
    LAYER_DEPTH[right.layer] - LAYER_DEPTH[left.layer]
  );
}

function sameReading(left: StoredRow, right: StoredRow): boolean {
  return left.layer === right.layer && left.runCreatedAt.getTime() === right.runCreatedAt.getTime();
}

/**
 * Rows grouped by `groupOf`; per group, the rows of the preferred reading,
 * once per `identityOf`.
 */
function collapse<R extends StoredRow>(
  rows: readonly R[],
  groupOf: (row: R) => string,
  identityOf: (row: R) => string,
): DisplaySelection<R> {
  const usable = rows.filter((row) => isUsable(row.grounding)).sort(preferred);
  const leads = new Map<string, R>();
  const kept = new Set<string>();
  const chosen: R[] = [];
  for (const row of usable) {
    const group = groupOf(row);
    const lead = leads.get(group) ?? row;
    leads.set(group, lead);
    const identity = `${group}\u{0}${identityOf(row)}`;
    if (sameReading(lead, row) && !kept.has(identity)) {
      kept.add(identity);
      chosen.push(row);
    }
  }
  return {
    rows: chosen,
    notFound: rows.filter((row) => row.grounding === 'not_found').length,
    valueMismatch: rows.filter((row) => row.grounding === 'value_mismatch').length,
    superseded: usable.length - chosen.length,
  };
}

/**
 * Requirements to show, in reading order: what decides the bid first
 * (importance, with unjudged rows where their weight puts them), then what the
 * document requires plainly, then its preferences. Never ordered by verdict —
 * a list that reordered itself per bidder would make two assessments of the
 * same tender incomparable and move a row out from under the vendor's cursor
 * the moment they answered it.
 */
export function selectDisplayRequirements<R extends StoredRequirementRow>(
  rows: readonly R[],
): DisplaySelection<R> {
  const identity = (row: R): string => criterionFingerprint(row.key, row.expression);
  const selection = collapse(rows, (row) => row.key, identity);
  const ordered = [...selection.rows].sort(
    (left, right) =>
      IMPORTANCE_RANK[importanceLevel(left.importance)] -
        IMPORTANCE_RANK[importanceLevel(right.importance)] ||
      Number(right.isMandatory) - Number(left.isMandatory) ||
      compareText(left.key, right.key) ||
      compareText(identity(left), identity(right)),
  );
  return { ...selection, rows: ordered };
}

/**
 * Expert positions to show. Collapsed by title, not by role: an Environmental
 * and a Social Specialist may file under one role, and collapsing on it would
 * silently drop a seat the tender needs filled.
 */
export function selectDisplayPositions<P extends StoredPositionRow>(
  rows: readonly P[],
): DisplaySelection<P> {
  const fingerprint = (row: P): string => foldCase(row.title.trim());
  const selection = collapse(rows, fingerprint, fingerprint);
  const ordered = [...selection.rows].sort(
    (left, right) =>
      Number(right.isMandatory) - Number(left.isMandatory) ||
      compareText(fingerprint(left), fingerprint(right)),
  );
  return { ...selection, rows: ordered };
}
