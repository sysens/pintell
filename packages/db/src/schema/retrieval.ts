import type { JsonObject } from '@pintell/contracts';
import { type SQL, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  unique,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

import { organizations } from './accounts.js';
import { createdAt, descending, EMBEDDING_DIMENSIONS, timestamptz, tsvector } from './columns.js';
import { documents } from './documents.js';
import {
  chunkSourceTypeEnum,
  consultingSubcategoryEnum,
  indexStatusEnum,
  localeEnum,
  tenderCategoryEnum,
} from './enums.js';
import { notices } from './tenders.js';

// HNSW parameters: pgvector's defaults, stated so a change is a reviewed
// migration rather than a silent library upgrade.
const HNSW_PARAMETERS = { m: 16, ef_construction: 64 };

/**
 * A retrievable passage of a notice body or document, with its embedding and
 * lexical vector in the same row (rewrite decision R4): one store, one backup,
 * and no reconciliation between rows and vectors.
 */
export const chunks = pgTable(
  'chunks',
  {
    // Deterministic, derived by the indexer from the source and position, so a
    // re-index rewrites the same ids instead of accumulating duplicates.
    id: uuid().primaryKey(),
    sourceType: chunkSourceTypeEnum().notNull(),
    noticeId: text().references(() => notices.id, { onDelete: 'cascade' }),
    documentId: uuid().references(() => documents.id, { onDelete: 'cascade' }),
    // Non-null for chunks of a private upload: retrieval must filter on it.
    ownerOrganizationId: text().references(() => organizations.id, { onDelete: 'cascade' }),
    ordinal: integer().notNull(),
    page: integer(),
    // Offsets into the canonical source text the chunk was cut from.
    charStart: integer().notNull(),
    charEnd: integer().notNull(),
    // "Section 3 > Qualification" for structurally chunked uploads.
    headingPath: text(),
    text: text().notNull(),
    // Null until embedded; lexical search still finds the chunk meanwhile.
    embedding: vector({ dimensions: EMBEDDING_DIMENSIONS }),
    searchVector: tsvector().generatedAlwaysAs(
      (): SQL => sql`to_tsvector('english', ${chunks.text})`,
    ),
    // Award notices are history, not offers; similar-award search reads only
    // these and the chat labels them as finished contracts (legacy D47/D48).
    isAward: boolean().notNull().default(false),
    category: tenderCategoryEnum(),
    subcategory: consultingSubcategoryEnum(),
    createdAt: createdAt(),
  },
  (t) => [
    index('chunks_embedding_hnsw_idx')
      .using('hnsw', t.embedding.op('vector_cosine_ops'))
      .with(HNSW_PARAMETERS),
    // Genre beats topic in embedding space, so awards are filtered in the index
    // itself (legacy D48): a partial HNSW graph over award chunks only. Queries
    // reach it by stating `where is_award` literally, not `is_award = $1`.
    index('chunks_award_embedding_hnsw_idx')
      .using('hnsw', t.embedding.op('vector_cosine_ops'))
      .with(HNSW_PARAMETERS)
      .where(sql`${t.isAward}`),
    index('chunks_search_vector_idx').using('gin', t.searchVector),
    index('chunks_notice_idx').on(t.noticeId, t.ordinal),
    index('chunks_document_idx').on(t.documentId, t.ordinal),
    index('chunks_owner_idx')
      .on(t.ownerOrganizationId)
      .where(sql`${t.ownerOrganizationId} is not null`),
    check('chunks_has_source', sql`${t.noticeId} is not null or ${t.documentId} is not null`),
    check('chunks_offsets_in_order', sql`${t.charStart} >= 0 and ${t.charEnd} >= ${t.charStart}`),
  ],
);

/**
 * What has been embedded, so embedding it again costs nothing. A source is
 * stale when its content hash changed or it was embedded by another model or
 * pipeline version: vectors from two models are not comparable.
 */
export const indexedSources = pgTable(
  'indexed_sources',
  {
    // `notice:<id>` or `document:<uuid>`.
    sourceKey: text().primaryKey(),
    kind: chunkSourceTypeEnum().notNull(),
    // Typed references for cleanup and reporting: pruning a notice or document
    // removes its bookkeeping with it.
    noticeId: text().references(() => notices.id, { onDelete: 'cascade' }),
    documentId: uuid().references(() => documents.id, { onDelete: 'cascade' }),
    // SHA-256 of the exact canonical text that was chunked.
    contentHash: text().notNull(),
    chunkCount: integer().notNull().default(0),
    status: indexStatusEnum().notNull(),
    embedModel: text(),
    pipelineVersion: integer().notNull(),
    error: text(),
    indexedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    index('indexed_sources_kind_status_idx').on(t.kind, t.status),
    index('indexed_sources_indexed_at_idx').on(descending(t.indexedAt)),
    index('indexed_sources_notice_idx')
      .on(t.noticeId)
      .where(sql`${t.noticeId} is not null`),
    index('indexed_sources_document_idx')
      .on(t.documentId)
      .where(sql`${t.documentId} is not null`),
  ],
);

/**
 * Answers already given, keyed by scope (locale, notice, category) and question.
 * Never stores an answer that cites a live database record, a follow-up, or a
 * degraded answer (legacy D57): a cache entry is never a source.
 */
export const answerCache = pgTable(
  'answer_cache',
  {
    id: uuid().primaryKey().defaultRandom(),
    scopeKey: text().notNull(),
    // Exact tier: hash of the normalised question.
    questionHash: text().notNull(),
    questionNormalized: text().notNull(),
    locale: localeEnum().notNull(),
    // Semantic tier: the question's embedding.
    embedding: vector({ dimensions: EMBEDDING_DIMENSIONS }).notNull(),
    // Claims and their sources travel as one value: citations are indices into
    // the answer's own source list.
    answer: jsonb().$type<JsonObject>().notNull(),
    model: text(),
    hitCount: integer().notNull().default(0),
    lastHitAt: timestamptz(),
    createdAt: createdAt(),
    expiresAt: timestamptz().notNull(),
  },
  (t) => [
    unique('answer_cache_scope_question_key').on(t.scopeKey, t.questionHash),
    index('answer_cache_embedding_hnsw_idx')
      .using('hnsw', t.embedding.op('vector_cosine_ops'))
      .with(HNSW_PARAMETERS),
    index('answer_cache_expires_at_idx').on(t.expiresAt),
  ],
);

/**
 * Award notices closest in meaning to one notice, computed once and kept.
 * Stores candidates, not the panel: whether a neighbour has a named winner is
 * joined at read time because a re-parse can change it.
 */
export const similarAwards = pgTable(
  'similar_awards',
  {
    noticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    awardNoticeId: text()
      .notNull()
      .references(() => notices.id, { onDelete: 'cascade' }),
    score: real().notNull(),
    // The passage the match was made on; a score without it is an
    // unaccountable ranking.
    passage: text().notNull(),
    // No constraint: chunks are deleted and rewritten under the same
    // deterministic ids on every re-index, which would null a real foreign key.
    chunkId: uuid(),
    // Rows from an older method are ignored and recomputed.
    algoVersion: integer().notNull(),
    computedAt: timestamptz().notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.noticeId, t.awardNoticeId] }),
    index('similar_awards_notice_score_idx').on(t.noticeId, descending(t.score)),
    index('similar_awards_award_notice_idx').on(t.awardNoticeId),
    check('similar_awards_not_self', sql`${t.noticeId} <> ${t.awardNoticeId}`),
  ],
);
