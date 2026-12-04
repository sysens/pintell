import { chunks, documents, type Executor, notices } from '@pintell/db';
import { and, asc, desc, eq, ilike, isNotNull, isNull, or, type SQL, sql } from 'drizzle-orm';

import { cosineDistance } from '../vector/pgvector.js';
import { type ChunkFilters, chunkConditions } from './filters.js';
import { hitColumns } from './hit-row.js';
import { containsPattern } from './reference.js';

/**
 * The text search configuration both the stored `search_vector` and the query
 * are parsed with. English because the corpus is: the banks publish in English
 * even for Uzbek and Russian borrowers. A question in Uzbek or Russian finds
 * little here, and that is the dense arm's job — the embeddings are
 * multilingual.
 */
export const TEXT_SEARCH_CONFIG = 'english';

/**
 * Rows the lexical arm computes a rank over (legacy `LEXICAL_RANK_CAP`).
 * The GIN index finds matches; ranking costs per matching row, so it scales
 * with the match count, not the result count: "procurement" matched 22,341 of
 * 25,463 notices and ranking all of them took 2.6 s even from a stored vector.
 * Above the cap the sample is index order rather than best-ranked — a stated
 * loss, and the dense arm and fusion are unaffected by it.
 */
export const LEXICAL_RANK_CAP = 300;

export interface DenseQueryInput {
  vector: readonly number[];
  filters: ChunkFilters;
  candidates: number;
}

/**
 * Nearest chunks by cosine distance. The inner query is the index scan —
 * `order by embedding <=> $v limit n` is the shape an HNSW index serves —
 * and the outer one joins the display columns and sorts again, because an
 * iterative scan in `relaxed_order` may hand rows back slightly out of order.
 * A subquery with LIMIT is never flattened into the outer query, so the
 * re-sort cannot change which rows the index produced.
 */
export function denseQuery(db: Executor, input: DenseQueryInput) {
  const nearest = db
    .select({
      id: chunks.id,
      distance: cosineDistance(chunks.embedding, input.vector).as('distance'),
    })
    .from(chunks)
    .where(and(isNotNull(chunks.embedding), ...chunkConditions(input.filters)))
    .orderBy(sql`${sql.identifier('distance')}`)
    .limit(input.candidates)
    .as('nearest');
  return db
    .select({ ...hitColumns, distance: nearest.distance })
    .from(nearest)
    .innerJoin(chunks, eq(chunks.id, nearest.id))
    .leftJoin(notices, eq(notices.id, chunks.noticeId))
    .leftJoin(documents, eq(documents.id, chunks.documentId))
    .orderBy(asc(nearest.distance), asc(chunks.id));
}

export interface LexicalQueryInput {
  query: string;
  /** More keyword queries (`searchTerms`); a passage matching any one, or the query, matches. */
  alternatives?: readonly string[];
  filters: ChunkFilters;
  candidates: number;
  rankCap?: number;
}

function tsQuery(query: string): SQL {
  return sql`websearch_to_tsquery(${TEXT_SEARCH_CONFIG}::regconfig, ${query})`;
}

/**
 * Ranked full text over chunks. `websearch_to_tsquery` accepts what people
 * type into a search box — quotes, `or`, a stray minus — and never raises on
 * syntax, unlike `to_tsquery`. Matching (`@@`, served by the GIN index) and
 * ranking are split: ids first, capped, then `ts_rank_cd` over that sample,
 * read from the stored tsvector rather than re-parsing each text (652 ms
 * against 68 ms for 300 rows on the legacy corpus, D63).
 */
export function lexicalQuery(db: Executor, input: LexicalQueryInput) {
  const queries = [input.query, ...(input.alternatives ?? [])].map(tsQuery);
  const query =
    queries.length === 1 ? tsQuery(input.query) : sql`(${sql.join(queries, sql` || `)})`;
  const matched = db
    .select({ id: chunks.id })
    .from(chunks)
    .where(and(sql`${chunks.searchVector} @@ ${query}`, ...chunkConditions(input.filters)))
    .limit(input.rankCap ?? LEXICAL_RANK_CAP)
    .as('matched');
  const rank = sql<number>`ts_rank_cd(${chunks.searchVector}, ${query})`.mapWith(Number);
  return db
    .select({ ...hitColumns, rank: rank.as('rank') })
    .from(matched)
    .innerJoin(chunks, eq(chunks.id, matched.id))
    .leftJoin(notices, eq(notices.id, chunks.noticeId))
    .leftJoin(documents, eq(documents.id, chunks.documentId))
    .orderBy(desc(sql`${sql.identifier('rank')}`), asc(chunks.id))
    .limit(input.candidates);
}

export interface ReferenceQueryInput {
  codes: readonly string[];
  filters: ChunkFilters;
  limit: number;
}

/**
 * The opening passage of each notice whose reference or title contains a code
 * the reader typed — where a template states what is being bought. A reader
 * who typed a reference wants the tender, not whichever paragraph of it shares
 * their words. Only the short columns that carry a reference are searched,
 * never the body: a substring scan of every body answers a question about a
 * label by reading megabytes. An exact reference match sorts first.
 */
export function referenceQuery(db: Executor, input: ReferenceQueryInput) {
  if (input.codes.length === 0) {
    throw new RangeError('The reference probe needs at least one code');
  }
  const matchesCode = or(
    ...input.codes.flatMap((code) => [
      ilike(notices.bidReference, containsPattern(code)),
      ilike(notices.title, containsPattern(code)),
    ]),
  );
  const exact = sql.join(
    input.codes.map((code) => sql`${code.toUpperCase()}`),
    sql`, `,
  );
  return db
    .select(hitColumns)
    .from(chunks)
    .innerJoin(notices, eq(notices.id, chunks.noticeId))
    .leftJoin(documents, eq(documents.id, chunks.documentId))
    .where(
      and(
        isNull(chunks.documentId),
        eq(chunks.ordinal, 0),
        matchesCode,
        ...chunkConditions(input.filters),
      ),
    )
    .orderBy(
      sql`case when upper(coalesce(${notices.bidReference}, '')) in (${exact}) then 0 else 1 end`,
      sql`${notices.noticeDate} desc nulls last`,
      desc(notices.id),
    )
    .limit(input.limit);
}
