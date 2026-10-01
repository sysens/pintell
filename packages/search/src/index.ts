/**
 * Hybrid retrieval, the answer cache and similar-award neighbours over
 * PostgreSQL + pgvector (rewrite decision R4). The API reads through
 * `Retriever`, `AnswerCache`, `RecordSources`, `SimilarAwards#read` and
 * `IndexStatus`; the worker writes through `ChunkIndexer` and
 * `SimilarAwards#compute`.
 */
export {
  type Assembled,
  type AssembledHit,
  assemble,
  type AssembleInput,
  type MatchSource,
  openFirst,
  SCORE_THRESHOLD,
} from './retrieval/assemble.js';
export {
  awardPredicate,
  belongsToNotice,
  chunkConditions,
  type ChunkFilters,
  isSelective,
  visibleTo,
} from './retrieval/filters.js';
export {
  type ArmName,
  dedupeBy,
  type Fused,
  type FusionOptions,
  type RankedRun,
  reciprocalRankFusion,
  RRF_K,
} from './retrieval/fusion.js';
export { type ArmHit, type HitRow, SNIPPET_CHARS, snippetOf } from './retrieval/hit-row.js';
export {
  type ArmOutcome,
  decideMode,
  embeddingDegradedReason,
  type ModeDecision,
} from './retrieval/mode.js';
export { LEXICAL_RANK_CAP, TEXT_SEARCH_CONFIG } from './retrieval/queries.js';
export { embedQuery, type QueryEmbedding, vectorOf } from './retrieval/query-embedding.js';
export {
  MAX_REFERENCE_CODES,
  REFERENCE_LIMIT,
  REFERENCE_PATTERN,
  referenceCodes,
} from './retrieval/reference.js';
export {
  RERANK_DOCUMENT_MAX_CHARS,
  RERANK_TOP_N,
  type RerankCandidate,
  rerankCandidates,
  rerankDocument,
  type Reranker,
  type RerankOutcome,
} from './retrieval/rerank.js';
export {
  HYBRID_CANDIDATES,
  MAX_SEARCH_LIMIT,
  OPEN_OVERFETCH,
  type RetrievalFailure,
  type RetrievalStage,
  Retriever,
  type RetrieverOptions,
  type SearchInput,
  type SearchResponse,
} from './retrieval/retriever.js';
export {
  citationFor,
  type SearchHit,
  toChatPassage,
  toChatSource,
  toSearchHit,
  toSearchResult,
} from './retrieval/search-hit.js';
export { coveringSpans, type PdfLocation, type SpanLine } from './retrieval/spans.js';
export {
  DEFAULT_EF_SEARCH,
  MAX_EF_SEARCH,
  supportsIterativeScan,
  type VectorCapabilities,
  VectorCapabilityProbe,
} from './vector/pgvector.js';
export { type WarmedIndex, warmVectorIndexes } from './vector/warm.js';

export {
  ChunkIndexer,
  type ChunkIndexerOptions,
  type IndexSourceInput,
  type IndexSourceResult,
  WRITE_BATCH_ROWS,
} from './indexing/chunk-indexer.js';
export { STAMP_BATCH_IDS } from './indexing/stamping.js';
export {
  type PendingOptions,
  type PendingSources,
  pendingSources,
  staleIndexCondition,
} from './indexing/pending.js';
export {
  type ChunkIdFunction,
  type ChunkPayload,
  HEADING_SEPARATOR,
  type IndexableChunk,
} from './indexing/rows.js';
export {
  contentHash,
  decideIndexing,
  documentSourceKey,
  INDEX_PIPELINE_VERSION,
  type IndexDecision,
  type IndexReason,
  noticeSourceKey,
  type RecordedSource,
} from './indexing/source.js';

export {
  AnswerCache,
  type AnswerCacheOptions,
  CACHE_MAX_ENTRIES,
  type CachedAnswer,
  type CacheLookupInput,
  type CacheStoreInput,
  type CacheStoreResult,
  SWEEP_PROBABILITY,
} from './cache/answer-cache.js';
export {
  type AnswerScope,
  type AnswerToCache,
  type CachedPayload,
  cacheablePayload,
  cacheKeys,
  type CacheKeys,
} from './cache/entry.js';

export {
  type NeighbourEligibility,
  neighbourEligibility,
  NEIGHBOURS_KEPT,
  SIMILAR_AWARDS_ALGO_VERSION,
} from './similar/neighbours.js';
export {
  chooseRepresentatives,
  type Representative,
  titleWords,
} from './similar/representative.js';
export {
  type ChosenPassage,
  type ComputeOutcome,
  SimilarAwards,
  type SimilarAwardsOptions,
  type StoredNeighbour,
} from './similar/similar-awards.js';

export {
  type ChatRecords,
  formatDeadlineUtc,
  RecordSources,
  type RecordSourcesOptions,
} from './records/record-sources.js';
export { IndexStatus, type IndexStatusInput } from './status/index-status.js';
