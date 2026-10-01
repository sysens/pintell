import type { Executor } from '@pintell/db';

import {
  DEFAULT_EF_SEARCH,
  efSearchFor,
  VectorCapabilityProbe,
  withVectorSession,
} from '../vector/pgvector.js';
import {
  mergeNeighbours,
  NEIGHBOUR_MIN_SIMILARITY,
  NEIGHBOUR_SCAN,
  type NeighbourEligibility,
  neighbourEligibility,
  type NeighbourHit,
  NEIGHBOURS_KEPT,
  type NeighbourScope,
  onePerWinner,
  SIMILAR_AWARDS_ALGO_VERSION,
  similarityScore,
} from './neighbours.js';
import {
  CANDIDATE_CHUNKS,
  chooseRepresentatives,
  DUPLICATE_SCAN,
  DUPLICATE_THRESHOLD,
  type PassageCandidate,
  QUERY_CHUNKS,
  type Representative,
} from './representative.js';
import {
  candidatePassagesQuery,
  deleteNeighboursQuery,
  duplicateCountQuery,
  insertNeighboursQuery,
  neighbourNoticeQuery,
  neighbourQuery,
  pendingNeighboursQuery,
  storedNeighboursQuery,
} from './statements.js';

export interface SimilarAwardsOptions {
  algoVersion?: number;
  keep?: number;
  scan?: number;
  minSimilarity?: number;
  capabilities?: VectorCapabilityProbe;
  now?: () => Date;
}

/** The passage a computation matched on, for audit — without its vector. */
export interface ChosenPassage {
  chunkId: string;
  content: string;
  duplicates: number;
  topicality: number;
  isBoilerplate: boolean;
}

export type ComputeOutcome =
  | { status: 'computed'; neighbours: number; passages: ChosenPassage[] }
  | { status: 'ineligible'; reason: Extract<NeighbourEligibility, { eligible: false }>['reason'] }
  | { status: 'no_passages' }
  | { status: 'missing_notice' };

export interface StoredNeighbour {
  awardNoticeId: string;
  /** Cosine similarity, 0–1; only comparable within one notice's list. */
  score: number;
  /** The sentence the match was made on — the part of the panel a reader can check. */
  passage: string;
  chunkId: string | null;
  computedAt: Date;
  winnerKey: string | null;
}

/**
 * Award notices closest in meaning to a notice (legacy D45/D48, parity L-39),
 * computed once by the worker and read cheaply by the API. Computing it per
 * page view was about fifteen vector round trips for a panel that does not
 * change between views.
 */
export class SimilarAwards {
  private readonly probe: VectorCapabilityProbe;
  private readonly algoVersion: number;
  private readonly now: () => Date;

  constructor(
    private readonly db: Executor,
    private readonly options: SimilarAwardsOptions = {},
  ) {
    this.probe = options.capabilities ?? new VectorCapabilityProbe(db);
    this.algoVersion = options.algoVersion ?? SIMILAR_AWARDS_ALGO_VERSION;
    this.now = options.now ?? (() => new Date());
  }

  /** The notice's most representative passages, with the counts that justify the choice. */
  async representatives(
    noticeId: string,
    title: string,
    count = QUERY_CHUNKS,
  ): Promise<Representative[]> {
    return chooseRepresentatives(await this.candidates(noticeId), title, count);
  }

  /**
   * The notice's first passages in order, each with how many other notices
   * hold a near-duplicate of it — what `representatives` chooses from.
   */
  async candidates(noticeId: string): Promise<PassageCandidate[]> {
    const passages = await candidatePassagesQuery(this.db, noticeId, CANDIDATE_CHUNKS);
    const candidates: PassageCandidate[] = [];
    await withVectorSession(
      this.db,
      { efSearch: efSearchFor(DUPLICATE_SCAN, DEFAULT_EF_SEARCH), iterativeScan: false },
      async (tx) => {
        for (const passage of passages) {
          if (passage.embedding === null) {
            continue;
          }
          const [counted] = await duplicateCountQuery(tx, {
            vector: passage.embedding,
            noticeId,
            scan: DUPLICATE_SCAN,
            maxDistance: 1 - DUPLICATE_THRESHOLD,
          });
          candidates.push({
            chunkId: passage.chunkId,
            content: passage.content,
            embedding: passage.embedding,
            duplicates: counted?.duplicates ?? DUPLICATE_SCAN,
          });
        }
      },
    );
    return candidates;
  }

  /**
   * Searches and replaces the notice's stored neighbours in one transaction,
   * so a reader never sees the gap. An ineligible notice or one without
   * embedded passages has its rows removed: the fresh answer is "none", and
   * nothing is written for it, so a later indexing pass is retried.
   */
  async compute(noticeId: string): Promise<ComputeOutcome> {
    const [notice] = await neighbourNoticeQuery(this.db, noticeId);
    if (notice === undefined) {
      return { status: 'missing_notice' };
    }
    const eligibility = neighbourEligibility(notice.category, notice.subcategory);
    if (!eligibility.eligible) {
      await deleteNeighboursQuery(this.db, noticeId);
      return { status: 'ineligible', reason: eligibility.reason };
    }
    const chosen = await this.representatives(noticeId, notice.title ?? notice.projectName ?? '');
    if (chosen.length === 0) {
      await deleteNeighboursQuery(this.db, noticeId);
      return { status: 'no_passages' };
    }
    const found = await this.search(noticeId, eligibility.scope, chosen);
    const kept = mergeNeighbours(found).slice(0, this.options.keep ?? NEIGHBOURS_KEPT);
    const computedAt = this.now();
    await this.db.transaction(async (tx) => {
      await deleteNeighboursQuery(tx, noticeId);
      if (kept.length > 0) {
        await insertNeighboursQuery(
          tx,
          kept.map((hit) => ({
            noticeId,
            awardNoticeId: hit.awardNoticeId,
            score: hit.score,
            passage: hit.passage,
            chunkId: hit.chunkId,
            algoVersion: this.algoVersion,
            computedAt,
          })),
        );
      }
    });
    return {
      status: 'computed',
      neighbours: kept.length,
      passages: chosen.map((item) => ({
        chunkId: item.chunkId,
        content: item.content,
        duplicates: item.duplicates,
        topicality: item.topicality,
        isBoilerplate: item.isBoilerplate,
      })),
    };
  }

  /** The panel's candidates: current-version neighbours with a named winner, one row per winner. */
  async read(noticeId: string, options: { limit: number }): Promise<StoredNeighbour[]> {
    if (!Number.isInteger(options.limit) || options.limit < 1) {
      throw new RangeError(`limit must be a positive integer, got ${String(options.limit)}`);
    }
    const rows = await storedNeighboursQuery(this.db, noticeId, this.algoVersion);
    return onePerWinner(rows, options.limit);
  }

  /** Notices the `compute-neighbours` sweep should process next. */
  async pendingNotices(options: { limit: number; staleBefore?: Date }): Promise<string[]> {
    const rows = await pendingNeighboursQuery(this.db, {
      algoVersion: this.algoVersion,
      limit: options.limit,
      staleBefore: options.staleBefore,
    });
    return rows.map((row) => row.noticeId);
  }

  private async search(
    noticeId: string,
    scope: NeighbourScope,
    chosen: readonly Representative[],
  ): Promise<NeighbourHit[][]> {
    const scan = this.options.scan ?? NEIGHBOUR_SCAN;
    const maxDistance = 1 - (this.options.minSimilarity ?? NEIGHBOUR_MIN_SIMILARITY);
    const capabilities = await this.probe.read();
    return withVectorSession(
      this.db,
      // Awards of one direction are a small part of the corpus: without an
      // iterative scan the walk would stop at ef_search rows before reaching them.
      { efSearch: efSearchFor(scan, DEFAULT_EF_SEARCH), iterativeScan: capabilities.iterativeScan },
      async (tx) => {
        const runs: NeighbourHit[][] = [];
        for (const representative of chosen) {
          const rows = await neighbourQuery(tx, {
            vector: representative.embedding,
            noticeId,
            scope,
            scan,
            maxDistance,
          });
          runs.push(
            rows.flatMap((row) =>
              row.awardNoticeId === null
                ? []
                : [
                    {
                      awardNoticeId: row.awardNoticeId,
                      chunkId: row.chunkId,
                      score: similarityScore(row.distance),
                      passage: row.passage,
                    },
                  ],
            ),
          );
        }
        return runs;
      },
    );
  }
}
