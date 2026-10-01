import {
  EXTRACTION_LAYERS,
  type ExtractionLayer,
  type ExtractionRunStatus,
  type Grounding,
  NOTICE_SOURCES,
  type NoticeSource,
} from '@pintell/contracts';

import { ratio } from '../processors/extract/grounding-report.js';

/**
 * The grounding of everything the extraction pipeline has stored, over the
 * whole database (legacy `extract_requirements --status`, pipeline.py
 * `corpus_report`), beside the gold-set evaluation. The gold set says how a
 * prompt behaves on a handful of notices; this says how the stored corpus
 * actually came out, per layer, source and month.
 */

/** Extracted rows that carry a quote and its grounding, one table each. */
export const EXTRACTED_KINDS = [
  'requirement',
  'expert_position',
  'evaluation_criterion',
  'required_document',
] as const;
export type ExtractedKind = (typeof EXTRACTED_KINDS)[number];

/** Where a quote was cited from: the notice body, a mirrored document, a private upload. */
export const EVIDENCE_ORIGINS = ['body', 'document', 'upload'] as const;
export type EvidenceOrigin = (typeof EVIDENCE_ORIGINS)[number];

/** One group of stored rows, as the tally query returns it. */
export interface GroundingCount {
  readonly kind: ExtractedKind;
  readonly layer: ExtractionLayer;
  readonly source: NoticeSource;
  /** `YYYY-MM` (UTC) of the row's extraction. */
  readonly period: string;
  readonly evidence: EvidenceOrigin;
  readonly grounding: Grounding;
  readonly count: number;
}

export interface RunCount {
  readonly status: ExtractionRunStatus;
  readonly count: number;
}

export interface GroundingTally {
  readonly verified: number;
  readonly notFound: number;
  /** Quote found, a number of the criterion not in it: as much a miss as `notFound`. */
  readonly valueMismatch: number;
  readonly unchecked: number;
  readonly total: number;
  /** Rows the question applied to and was answered for: verified + not found + value mismatch. */
  readonly checked: number;
  /**
   * Verified share of the checked rows. Unchecked rows stay out of the
   * denominator: counting them as passes would let a layer that verifies
   * nothing raise the rate. Null, not zero, when nothing was checked.
   */
  readonly groundedRate: number | null;
  /** Not-found share of the checked rows: the hallucination signal. */
  readonly notFoundRate: number | null;
  /** Share of all rows never checked (ungrounded). */
  readonly uncheckedShare: number | null;
}

export interface GroupTally extends GroundingTally {
  readonly key: string;
}

export interface PeriodRange {
  /** First month included (`YYYY-MM`); null reads from the beginning. */
  readonly from: string | null;
  /** Last month included; null reads to now. */
  readonly to: string | null;
}

export interface CorpusGroundingReport {
  readonly measured: 'grounding';
  readonly scope: PeriodRange;
  readonly total: GroundingTally;
  readonly byLayer: readonly GroupTally[];
  readonly bySource: readonly GroupTally[];
  readonly byPeriod: readonly GroupTally[];
  readonly byKind: readonly GroupTally[];
  readonly byEvidence: readonly GroupTally[];
  readonly runs: { readonly total: number } & Readonly<Record<ExtractionRunStatus, number>>;
}

interface Counts {
  verified: number;
  notFound: number;
  valueMismatch: number;
  unchecked: number;
}

const NO_COUNTS: Readonly<Counts> = { verified: 0, notFound: 0, valueMismatch: 0, unchecked: 0 };

function add(counts: Counts, row: GroundingCount): void {
  switch (row.grounding) {
    case 'verified':
      counts.verified += row.count;
      break;
    case 'not_found':
      counts.notFound += row.count;
      break;
    case 'value_mismatch':
      counts.valueMismatch += row.count;
      break;
    case 'unchecked':
      counts.unchecked += row.count;
      break;
  }
}

function tally(counts: Counts): GroundingTally {
  const checked = counts.verified + counts.notFound + counts.valueMismatch;
  const total = checked + counts.unchecked;
  return {
    ...counts,
    total,
    checked,
    groundedRate: ratio(counts.verified, checked),
    notFoundRate: ratio(counts.notFound, checked),
    uncheckedShare: ratio(counts.unchecked, total),
  };
}

/** One tally per key present, in `order` (keys outside it follow, sorted). */
function groupBy(
  rows: readonly GroundingCount[],
  keyOf: (row: GroundingCount) => string,
  order: readonly string[],
): GroupTally[] {
  const groups = new Map<string, Counts>();
  for (const row of rows) {
    const key = keyOf(row);
    const counts = groups.get(key) ?? { ...NO_COUNTS };
    add(counts, row);
    groups.set(key, counts);
  }
  const rank = (key: string) => {
    const index = order.indexOf(key);
    return index === -1 ? order.length : index;
  };
  return [...groups.entries()]
    .sort(([left], [right]) => rank(left) - rank(right) || left.localeCompare(right))
    .map(([key, counts]) => ({ key, ...tally(counts) }));
}

export function summariseCorpusGrounding(
  rows: readonly GroundingCount[],
  runs: readonly RunCount[],
  scope: PeriodRange,
): CorpusGroundingReport {
  const total: Counts = { ...NO_COUNTS };
  for (const row of rows) {
    add(total, row);
  }
  const runCount = (status: ExtractionRunStatus) =>
    runs.filter((run) => run.status === status).reduce((sum, run) => sum + run.count, 0);
  return {
    measured: 'grounding',
    scope,
    total: tally(total),
    byLayer: groupBy(rows, (row) => row.layer, EXTRACTION_LAYERS),
    bySource: groupBy(rows, (row) => row.source, NOTICE_SOURCES),
    byPeriod: groupBy(rows, (row) => row.period, []),
    byKind: groupBy(rows, (row) => row.kind, EXTRACTED_KINDS),
    byEvidence: groupBy(rows, (row) => row.evidence, EVIDENCE_ORIGINS),
    runs: {
      total: runs.reduce((sum, run) => sum + run.count, 0),
      running: runCount('running'),
      ok: runCount('ok'),
      degraded: runCount('degraded'),
      failed: runCount('failed'),
    },
  };
}
