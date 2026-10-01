import { type Executor, indexedSources } from '@pintell/db';
import { and, asc, eq, gte, isNotNull } from 'drizzle-orm';

import {
  BOILERPLATE_DUPLICATES,
  CANDIDATE_CHUNKS,
  chooseRepresentatives,
  DUPLICATE_SCAN,
  type PassageCandidate,
  titleWords,
  topicalityOf,
} from './representative.js';
import { SimilarAwards } from './similar-awards.js';
import { neighbourNoticeQuery } from './statements.js';

/**
 * How distinctive the similar-awards passage choice is (legacy
 * `eval_representative`). The gold set is the corpus, not a hand-labelled
 * file: a passage is judged by how many other notices carry a near-duplicate
 * of it — a sentence naming a 220 kV substation is shared with nobody, the
 * paragraph about the Procurement Regulations with thousands. Lower is
 * better, and the archive is the authority on what is common in the archive.
 *
 * The choice is compared with the notice's first passage, the stand-in for
 * the centroid it replaced: a centroid over a mostly-boilerplate notice lands
 * nearest its opening template. Read-only, and it embeds nothing.
 */

/** Notices with fewer passages offer no choice worth measuring. */
export const MIN_SAMPLE_CHUNKS = 3;

export interface PassageScore {
  /** Other notices holding a near-duplicate, capped at `DUPLICATE_SCAN`. */
  readonly duplicates: number;
  /** Title words the passage repeats. */
  readonly topicality: number;
}

export interface PassageMeasure {
  readonly noticeId: string;
  readonly first: PassageScore;
  readonly chosen: PassageScore & { readonly content: string; readonly considered: number };
}

export interface StrategySummary {
  readonly medianDuplicates: number | null;
  readonly meanDuplicates: number | null;
  /** Share still at the scan ceiling: the reader is shown a sentence that says nothing specific. */
  readonly boilerplateRate: number | null;
  /** Share shared with fewer than `BOILERPLATE_DUPLICATES` other notices. */
  readonly distinctiveRate: number | null;
  /** Share repeating at least one title word. */
  readonly onTopicRate: number | null;
}

export interface RepresentativeEvaluation {
  readonly requested: number;
  readonly measured: number;
  /** Passages compared per notice (`CANDIDATE_CHUNKS`). */
  readonly candidates: number;
  /** Neighbours scanned per count (`DUPLICATE_SCAN`): a passage at it is boilerplate. */
  readonly ceiling: number;
  readonly first: StrategySummary;
  readonly chosen: StrategySummary;
  /** Notices whose chosen passage is less common than their first one. */
  readonly moreDistinctive: number;
  /** Notices whose chosen passage is more common: a topical passage won over a rarer one. */
  readonly lessDistinctive: number;
}

function share(part: number, whole: number): number | null {
  return whole === 0 ? null : Math.round((part / whole) * 1000) / 1000;
}

export function median(values: readonly number[]): number | null {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  if (upper === undefined) {
    return null;
  }
  const lower = sorted[middle - 1];
  return sorted.length % 2 === 1 || lower === undefined ? upper : (lower + upper) / 2;
}

/** One notice's first passage against the one chosen for it; null when it has none. */
export function measureNotice(
  noticeId: string,
  title: string,
  candidates: readonly PassageCandidate[],
): PassageMeasure | null {
  const first = candidates[0];
  const [best] = chooseRepresentatives(candidates, title, 1);
  if (first === undefined || best === undefined) {
    return null;
  }
  return {
    noticeId,
    first: {
      duplicates: first.duplicates,
      topicality: topicalityOf(first.content, titleWords(title)),
    },
    chosen: {
      duplicates: best.duplicates,
      topicality: best.topicality,
      content: best.content,
      considered: best.considered,
    },
  };
}

export function summariseStrategy(scores: readonly PassageScore[]): StrategySummary {
  const duplicates = scores.map((score) => score.duplicates);
  const total = duplicates.reduce((sum, value) => sum + value, 0);
  return {
    medianDuplicates: median(duplicates),
    meanDuplicates: scores.length === 0 ? null : Math.round((total / scores.length) * 10) / 10,
    boilerplateRate: share(
      duplicates.filter((value) => value >= DUPLICATE_SCAN).length,
      scores.length,
    ),
    distinctiveRate: share(
      duplicates.filter((value) => value < BOILERPLATE_DUPLICATES).length,
      scores.length,
    ),
    onTopicRate: share(scores.filter((score) => score.topicality > 0).length, scores.length),
  };
}

export function summariseEvaluation(
  measures: readonly PassageMeasure[],
  requested: number,
): RepresentativeEvaluation {
  return {
    requested,
    measured: measures.length,
    candidates: CANDIDATE_CHUNKS,
    ceiling: DUPLICATE_SCAN,
    first: summariseStrategy(measures.map((measure) => measure.first)),
    chosen: summariseStrategy(measures.map((measure) => measure.chosen)),
    moreDistinctive: measures.filter((m) => m.chosen.duplicates < m.first.duplicates).length,
    lessDistinctive: measures.filter((m) => m.chosen.duplicates > m.first.duplicates).length,
  };
}

/** Indexed notices in source-key order, so two runs over an unchanged archive compare. */
export function sampleNoticesQuery(db: Executor, sample: number) {
  if (!Number.isSafeInteger(sample) || sample < 1) {
    throw new RangeError(`sample must be a positive integer, got ${String(sample)}`);
  }
  return db
    .select({ noticeId: indexedSources.noticeId })
    .from(indexedSources)
    .where(
      and(
        eq(indexedSources.kind, 'notice'),
        eq(indexedSources.status, 'indexed'),
        gte(indexedSources.chunkCount, MIN_SAMPLE_CHUNKS),
        isNotNull(indexedSources.noticeId),
      ),
    )
    .orderBy(asc(indexedSources.sourceKey))
    .limit(sample);
}

/** Measures up to `sample` notices with the production candidate counts; queries only. */
export async function measureRepresentatives(
  db: Executor,
  sample: number,
): Promise<PassageMeasure[]> {
  const similar = new SimilarAwards(db);
  const measures: PassageMeasure[] = [];
  for (const { noticeId } of await sampleNoticesQuery(db, sample)) {
    if (noticeId === null) {
      continue;
    }
    const [notice] = await neighbourNoticeQuery(db, noticeId);
    const title = notice?.title ?? notice?.projectName ?? '';
    const measure = measureNotice(noticeId, title, await similar.candidates(noticeId));
    if (measure !== null) {
      measures.push(measure);
    }
  }
  return measures;
}
