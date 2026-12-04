import { SELECTION_OVERFETCH } from '@pintell/ai/chat';
import { ensureError, type RetrievalDegradedReason, type RetrievalMode } from '@pintell/contracts';
import type { Executor } from '@pintell/db';

import {
  DEFAULT_EF_SEARCH,
  efSearchFor,
  VectorCapabilityProbe,
  vectorLiteral,
  withVectorSession,
} from '../vector/pgvector.js';
import { type AssembledHit, assemble } from './assemble.js';
import { type ChunkFilters, isSelective } from './filters.js';
import { dedupeBy } from './fusion.js';
import type { ArmHit } from './hit-row.js';
import { type ArmOutcome, embeddingDegradedReason } from './mode.js';
import { denseQuery, lexicalQuery, referenceQuery } from './queries.js';
import type { QueryEmbedding } from './query-embedding.js';
import { REFERENCE_LIMIT, referenceCodes } from './reference.js';
import { type SearchHit, toSearchHit } from './search-hit.js';
import {
  coveringSpans,
  pageKey,
  type PdfLocation,
  type PdfPageKey,
  pdfLocationOf,
  spanQuery,
  spansByPage,
} from './spans.js';

/**
 * Candidates each arm contributes before fusion, at least (legacy
 * `RAG_HYBRID_CANDIDATES`). A top-five list agrees with almost nothing; fusion
 * needs lists long enough for agreement between the arms to mean something.
 */
export const HYBRID_CANDIDATES = 20;

/**
 * How much deeper each arm reaches when open tenders are preferred. Of ~25,000
 * indexed notices only a few dozen are open; their passages rank well for what
 * a vendor asks, and beyond this depth the extra rows are read for nobody.
 */
export const OPEN_OVERFETCH = 12;

/** The contract's own ceiling (`searchBodySchema.limit`). */
export const MAX_SEARCH_LIMIT = 50;

export interface RetrieverOptions {
  hybridCandidates?: number;
  lexicalRankCap?: number;
  scoreThreshold?: number;
  rrfK?: number;
  efSearch?: number;
  now?: () => Date;
  /** One probe can serve the retriever, the answer cache and similar awards. */
  capabilities?: VectorCapabilityProbe;
}

export interface SearchInput {
  query: string;
  /** Null when this deployment has no embedder: the search runs lexical-only and says so. */
  queryEmbedding: QueryEmbedding | null;
  /**
   * English keyword queries from the question (`searchTerms`), for a question
   * without an embedding: the lexical arm also accepts a passage matching any.
   */
  alternatives?: readonly string[];
  filters: ChunkFilters;
  /** Passages returned, 1–50. */
  limit: number;
  /** Candidates offered to selection per passage returned; defaults to the ai package's. */
  overfetch?: number;
  /** Open tenders first (the unscoped chat). Orders and labels; never discards. */
  preferOpen?: boolean;
}

export type RetrievalStage = 'embedding' | 'dense' | 'lexical' | 'spans';

/** An error caught on the way, kept for the caller's log rather than swallowed. */
export interface RetrievalFailure {
  stage: RetrievalStage;
  error: Error;
}

export interface SearchResponse {
  hits: SearchHit[];
  /** Anything but `hybrid` is shown to the reader as a degraded search. */
  mode: RetrievalMode;
  degradedReason: RetrievalDegradedReason | null;
  failures: RetrievalFailure[];
  tookMs: number;
}

function failureOf(stage: RetrievalStage, outcome: ArmOutcome<ArmHit>): RetrievalFailure[] {
  return outcome.status === 'unavailable' && outcome.error !== null
    ? [{ stage, error: outcome.error }]
    : [];
}

/**
 * Hybrid retrieval over PostgreSQL: pgvector HNSW (dense), stored-tsvector full
 * text plus a reference-code probe (lexical), fused by Reciprocal Rank Fusion.
 * The two arms run concurrently; either failing degrades the response to the
 * other with a stated reason, and both failing returns nothing with that
 * reason — never an exception for a state of the deployment.
 */
export class Retriever {
  private readonly probe: VectorCapabilityProbe;
  private readonly now: () => Date;

  constructor(
    private readonly db: Executor,
    private readonly options: RetrieverOptions = {},
  ) {
    this.probe = options.capabilities ?? new VectorCapabilityProbe(db);
    this.now = options.now ?? (() => new Date());
  }

  async search(input: SearchInput): Promise<SearchResponse> {
    const started = performance.now();
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > MAX_SEARCH_LIMIT) {
      throw new RangeError(`limit must be an integer in 1–${String(MAX_SEARCH_LIMIT)}`);
    }
    const query = input.query.trim();
    if (query === '') {
      return { hits: [], mode: 'hybrid', degradedReason: null, failures: [], tookMs: 0 };
    }
    const overfetch = input.overfetch ?? SELECTION_OVERFETCH;
    const preferOpen = input.preferOpen ?? false;
    const candidates =
      Math.max(this.options.hybridCandidates ?? HYBRID_CANDIDATES, input.limit * overfetch) *
      (preferOpen ? OPEN_OVERFETCH : 1);

    const [dense, lexical] = await Promise.all([
      this.denseArm(input.queryEmbedding, input.filters, candidates),
      this.lexicalArm(query, input.alternatives ?? [], input.filters, candidates),
    ]);
    const failures = [
      ...failureOf(
        dense.status === 'unavailable' && dense.reason !== 'vector_search_failed'
          ? 'embedding'
          : 'dense',
        dense,
      ),
      ...failureOf('lexical', lexical),
    ];
    const { hits, decision } = assemble({
      dense,
      lexical,
      limit: input.limit,
      overfetch,
      scopedToNotice: input.filters.noticeId !== undefined,
      preferOpen,
      now: this.now(),
      rrfK: this.options.rrfK,
      scoreThreshold: this.options.scoreThreshold,
    });
    const pdf = await this.locatePdfPassages(hits, failures);
    return {
      hits: hits.map((hit) => toSearchHit(hit, pdf.get(hit.row.id) ?? null)),
      mode: decision.mode,
      degradedReason: decision.degradedReason,
      failures,
      tookMs: Math.round(performance.now() - started),
    };
  }

  private async denseArm(
    embedding: QueryEmbedding | null,
    filters: ChunkFilters,
    candidates: number,
  ): Promise<ArmOutcome<ArmHit>> {
    if (embedding === null) {
      return { status: 'unavailable', reason: 'embeddings_unavailable', error: null };
    }
    if (!embedding.ok) {
      return {
        status: 'unavailable',
        reason: embeddingDegradedReason(embedding.failure),
        error: embedding.error,
      };
    }
    // Outside the catch: a vector of the wrong width is a programmer error,
    // not a degraded search.
    vectorLiteral(embedding.vector);
    try {
      const capabilities = await this.probe.read();
      const settings = {
        efSearch: efSearchFor(candidates, this.options.efSearch ?? DEFAULT_EF_SEARCH),
        iterativeScan: capabilities.iterativeScan && isSelective(filters),
      };
      const rows = await withVectorSession(this.db, settings, (tx) =>
        denseQuery(tx, { vector: embedding.vector, filters, candidates }).execute(),
      );
      return {
        status: 'ok',
        hits: rows.map((row) => ({ row, similarity: 1 - row.distance, viaReference: false })),
      };
    } catch (caught) {
      return { status: 'unavailable', reason: 'vector_search_failed', error: ensureError(caught) };
    }
  }

  /**
   * Reference hits head the lexical list, so the notice a reader named
   * outranks the notices that merely share its words before fusion sees
   * either; the list is deduplicated because both probes can return the
   * same opening passage.
   */
  private async lexicalArm(
    query: string,
    alternatives: readonly string[],
    filters: ChunkFilters,
    candidates: number,
  ): Promise<ArmOutcome<ArmHit>> {
    const codes = referenceCodes(query);
    try {
      const [references, matches] = await Promise.all([
        codes.length > 0
          ? referenceQuery(this.db, { codes, filters, limit: REFERENCE_LIMIT }).execute()
          : Promise.resolve([]),
        lexicalQuery(this.db, {
          query,
          alternatives,
          filters,
          candidates,
          rankCap: this.options.lexicalRankCap,
        }).execute(),
      ]);
      const hits = dedupeBy<ArmHit>(
        [
          ...references.map((row) => ({ row, similarity: null, viaReference: true })),
          ...matches.map((row) => ({ row, similarity: null, viaReference: false })),
        ],
        (hit) => hit.row.id,
      );
      return { status: 'ok', hits: hits.slice(0, candidates) };
    } catch (caught) {
      return { status: 'unavailable', reason: 'lexical_search_failed', error: ensureError(caught) };
    }
  }

  /** Span lookups for the PDF passages actually returned (see `coveringSpans` for the rule). */
  private async locatePdfPassages(
    hits: readonly AssembledHit[],
    failures: RetrievalFailure[],
  ): Promise<Map<string, PdfLocation>> {
    const located = new Map<string, PdfLocation>();
    const keys = new Map<string, PdfPageKey>();
    for (const { row } of hits) {
      if (row.documentId !== null && row.page !== null) {
        const key = { documentId: row.documentId, page: row.page };
        keys.set(pageKey(key), key);
      }
    }
    if (keys.size === 0) {
      return located;
    }
    let pages;
    try {
      pages = spansByPage(await spanQuery(this.db, [...keys.values()]).execute());
    } catch (caught) {
      // The passages stand without boxes; their citations fall back to text offsets.
      failures.push({ stage: 'spans', error: ensureError(caught) });
      return located;
    }
    for (const { row } of hits) {
      if (row.documentId === null || row.page === null) {
        continue;
      }
      const run = coveringSpans(
        row.text,
        pages.get(pageKey({ documentId: row.documentId, page: row.page })) ?? [],
      );
      const location = pdfLocationOf(row.page, run);
      if (location !== null) {
        located.set(row.id, location);
      }
    }
    return located;
  }
}
