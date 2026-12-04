import type { ChunkSourceType, ConsultingSubcategory, TenderCategory } from '@pintell/contracts';
import { type chunks, EMBEDDING_DIMENSIONS } from '@pintell/db';

import type { SourceScope } from './source.js';

/**
 * The chunk as `@pintell/documents` produces it (its `Chunk`), as far as the
 * index needs it; a documents `Chunk` is assignable as is.
 */
export interface IndexableChunk {
  readonly ordinal: number;
  readonly text: string;
  readonly embedText: string;
  readonly charStart: number | null;
  readonly charEnd: number | null;
  readonly page: number | null;
  readonly headingPath: readonly string[] | null;
}

/** `chunkId` from `@pintell/documents/chunking`: deterministic, never allocated. */
export type ChunkIdFunction = (sourceKey: string, ordinal: number) => string;

/** The breadcrumb separator `@pintell/documents` prints (`PATH_SEPARATOR`). */
export const HEADING_SEPARATOR = ' › ';

/** Columns copied onto every chunk so filters run inside the index scan. */
export interface ChunkPayload {
  isAward: boolean;
  category: TenderCategory | null;
  subcategory: ConsultingSubcategory | null;
}

export type ChunkInsert = typeof chunks.$inferInsert;

/**
 * Rejects chunk lists the index cannot store faithfully. Ordinals must run
 * 0..n-1 in order: stale rows are removed as "ordinal ≥ n", which is only
 * right when the new list has no gaps.
 */
export function validateChunks(list: readonly IndexableChunk[]): void {
  list.forEach((chunk, position) => {
    if (chunk.ordinal !== position) {
      throw new RangeError(
        `Chunk ordinals must run 0..n-1 in order; position ${String(position)} holds ${String(chunk.ordinal)}`,
      );
    }
    if (chunk.text.trim() === '') {
      throw new RangeError(`Chunk ${String(position)} has no text`);
    }
    if ((chunk.charStart === null) !== (chunk.charEnd === null)) {
      throw new RangeError(`Chunk ${String(position)} has only one offset`);
    }
    if (
      chunk.charStart !== null &&
      chunk.charEnd !== null &&
      (!Number.isInteger(chunk.charStart) ||
        !Number.isInteger(chunk.charEnd) ||
        chunk.charStart < 0 ||
        chunk.charEnd < chunk.charStart)
    ) {
      throw new RangeError(`Chunk ${String(position)} has offsets out of order`);
    }
    if (chunk.page !== null && (!Number.isInteger(chunk.page) || chunk.page < 1)) {
      throw new RangeError(`Chunk ${String(position)} has page ${String(chunk.page)}`);
    }
  });
}

/**
 * What the embedding model reads per chunk: `embedText` (which may carry a
 * heading breadcrumb that exists nowhere in the document), or the passage
 * itself when a chunker left it blank.
 */
export function embeddingInputs(list: readonly IndexableChunk[]): string[] {
  return list.map((chunk) => (chunk.embedText.trim() === '' ? chunk.text : chunk.embedText));
}

function checkVectors(vectors: readonly (readonly number[])[], expected: number): void {
  if (vectors.length !== expected) {
    // Nothing in a vector says which text it belongs to: a short batch would
    // attach every later vector to the wrong passage.
    throw new RangeError(`Expected ${String(expected)} vectors, got ${String(vectors.length)}`);
  }
  for (const vector of vectors) {
    if (
      vector.length !== EMBEDDING_DIMENSIONS ||
      !vector.every((value) => Number.isFinite(value))
    ) {
      throw new RangeError(`Every vector must hold ${String(EMBEDDING_DIMENSIONS)} finite numbers`);
    }
  }
}

export interface ChunkRowsInput {
  sourceKey: string;
  sourceType: ChunkSourceType;
  scope: SourceScope;
  ownerOrganizationId: string | null;
  chunks: readonly IndexableChunk[];
  /** Null for a keyword-only source: its passages are stored without vectors. */
  vectors: readonly (readonly number[])[] | null;
  payload: ChunkPayload;
  chunkId: ChunkIdFunction;
}

/**
 * Rows for `chunks`, one per passage. A passage the chunker could not locate
 * is stored as the empty range [0, 0): the columns are required, and an empty
 * range selects nothing, where a guessed one would highlight words the
 * passage does not say.
 */
export function chunkRows(input: ChunkRowsInput): ChunkInsert[] {
  validateChunks(input.chunks);
  if (input.vectors !== null) {
    checkVectors(input.vectors, input.chunks.length);
  }
  const vectors = input.vectors;
  const noticeId = input.scope.noticeId;
  const documentId = input.scope.kind === 'document' ? input.scope.documentId : null;
  return input.chunks.map((chunk, position) => {
    const path = chunk.headingPath?.filter((part) => part.trim() !== '') ?? [];
    return {
      id: input.chunkId(input.sourceKey, chunk.ordinal),
      sourceType: input.sourceType,
      noticeId,
      documentId,
      ownerOrganizationId: input.ownerOrganizationId,
      ordinal: chunk.ordinal,
      page: chunk.page,
      charStart: chunk.charStart ?? 0,
      charEnd: chunk.charEnd ?? 0,
      headingPath: path.length > 0 ? path.join(HEADING_SEPARATOR) : null,
      text: chunk.text,
      embedding: vectors === null ? null : [...(vectors[position] ?? [])],
      isAward: input.payload.isAward,
      category: input.payload.category,
      subcategory: input.payload.subcategory,
    };
  });
}
