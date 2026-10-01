import type { ChunkSourceType, ConsultingSubcategory, TenderCategory } from '@pintell/contracts';
import { chunks, noticeDocuments } from '@pintell/db';
import { eq, inArray, type SQL, sql } from 'drizzle-orm';

/** Hard filters of a search. Applied inside every arm, never to its results. */
export interface ChunkFilters {
  /** One tender: its body, and every document the notice links. */
  noticeId?: string;
  documentIds?: readonly string[];
  category?: TenderCategory;
  subcategory?: ConsultingSubcategory;
  sourceTypes?: readonly ChunkSourceType[];
  isAward?: boolean;
  /**
   * The reader's organization, or null for anonymous readers and background
   * jobs. Required rather than optional: every caller has to decide what the
   * reader may see, because a private upload returned to another vendor is
   * the leak the legacy system shipped (Q13).
   */
  organizationId: string | null;
}

/**
 * A chunk with an owner is visible only to that organization; a chunk without
 * one is public. Present in every query this package runs, whatever else the
 * caller asked for.
 */
export function visibleTo(organizationId: string | null): SQL {
  if (organizationId === null) {
    return sql`${chunks.ownerOrganizationId} is null`;
  }
  return sql`(${chunks.ownerOrganizationId} is null or ${chunks.ownerOrganizationId} = ${organizationId})`;
}

/**
 * The notice's own chunks and those of every document it links. A document is
 * indexed once, under whichever notice it was first harvested for, so a
 * `notice_id` comparison alone would hide a ToR shared by two lots of one
 * project from the second lot's scoped search.
 */
export function belongsToNotice(noticeId: string): SQL {
  return sql`(${chunks.noticeId} = ${noticeId} or ${chunks.documentId} in (select ${noticeDocuments.documentId} from ${noticeDocuments} where ${noticeDocuments.noticeId} = ${noticeId}))`;
}

/**
 * Award chunks are selected with the literal `is_award` predicate: the partial
 * HNSW index over award chunks is only chosen for a query that states its
 * predicate verbatim, never for `is_award = $1`.
 */
export function awardPredicate(isAward: boolean): SQL {
  return isAward ? sql`${chunks.isAward}` : sql`not ${chunks.isAward}`;
}

export function chunkConditions(filters: ChunkFilters): SQL[] {
  const conditions: SQL[] = [visibleTo(filters.organizationId)];
  if (filters.noticeId !== undefined) {
    conditions.push(belongsToNotice(filters.noticeId));
  }
  if (filters.documentIds !== undefined) {
    // An explicitly empty list restricts to nothing (drizzle renders `false`).
    conditions.push(inArray(chunks.documentId, [...filters.documentIds]));
  }
  if (filters.category !== undefined) {
    conditions.push(eq(chunks.category, filters.category));
  }
  if (filters.subcategory !== undefined) {
    conditions.push(eq(chunks.subcategory, filters.subcategory));
  }
  if (filters.sourceTypes !== undefined) {
    conditions.push(inArray(chunks.sourceType, [...filters.sourceTypes]));
  }
  if (filters.isAward !== undefined) {
    conditions.push(awardPredicate(filters.isAward));
  }
  return conditions;
}

/**
 * Whether the filters narrow the corpus enough that an HNSW post-filter would
 * starve. Visibility alone does not: public chunks are nearly all of them.
 */
export function isSelective(filters: ChunkFilters): boolean {
  return (
    filters.noticeId !== undefined ||
    filters.documentIds !== undefined ||
    filters.category !== undefined ||
    filters.subcategory !== undefined ||
    filters.sourceTypes !== undefined ||
    filters.isAward !== undefined
  );
}
