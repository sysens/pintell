import type { ChunkSourceType, ConsultingSubcategory, TenderCategory } from '@pintell/contracts';
import { isOpen, isOpportunity } from '@pintell/domain/tenders';
import { chunks, documents, notices } from '@pintell/db';

/**
 * The columns every arm selects for a hit, so the three queries cannot drift
 * apart in what a citation receives. The notice and document are left-joined:
 * a private upload may have no notice, a notice body has no document.
 */
export const hitColumns = {
  id: chunks.id,
  sourceType: chunks.sourceType,
  noticeId: chunks.noticeId,
  documentId: chunks.documentId,
  ownerOrganizationId: chunks.ownerOrganizationId,
  page: chunks.page,
  charStart: chunks.charStart,
  charEnd: chunks.charEnd,
  headingPath: chunks.headingPath,
  text: chunks.text,
  isAward: chunks.isAward,
  category: chunks.category,
  subcategory: chunks.subcategory,
  noticeTitle: notices.title,
  projectName: notices.projectName,
  noticeType: notices.noticeType,
  deadlineAt: notices.deadlineAt,
  documentTitle: documents.title,
  documentFilename: documents.filename,
};

export interface HitRow {
  id: string;
  sourceType: ChunkSourceType;
  noticeId: string | null;
  documentId: string | null;
  ownerOrganizationId: string | null;
  page: number | null;
  charStart: number;
  charEnd: number;
  headingPath: string | null;
  text: string;
  isAward: boolean;
  category: TenderCategory | null;
  subcategory: ConsultingSubcategory | null;
  noticeTitle: string | null;
  projectName: string | null;
  noticeType: string | null;
  deadlineAt: Date | null;
  documentTitle: string | null;
  documentFilename: string | null;
}

/** One arm's view of a hit, before fusion. */
export interface ArmHit {
  row: HitRow;
  /** Cosine similarity when the dense arm found it; the lexical arm has no such number. */
  similarity: number | null;
  /** Found by the reference-code probe rather than by ranked full text. */
  viaReference: boolean;
}

/**
 * What the citation dock shows as the source's name: a document's title (or
 * its filename) for document passages, the notice title (or the project) for
 * notice passages, and the notice id before an empty string.
 */
export function titleOf(row: HitRow): string {
  const candidates =
    row.documentId === null
      ? [row.noticeTitle, row.projectName, row.noticeId]
      : [row.documentTitle, row.documentFilename, row.noticeTitle, row.noticeId];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim() ?? '';
    if (trimmed !== '') {
      return trimmed;
    }
  }
  return '';
}

/**
 * Whether the passage's tender takes bids now — stated per hit, never
 * inferred downstream. Null without a notice or without a deadline; false for
 * awards, general notices and cancellations (the domain `isOpen` and
 * `isOpportunity` rules, so this agrees with the tender list).
 */
export function tenderOpenOf(row: HitRow, now: Date): boolean | null {
  if (row.noticeId === null) {
    return null;
  }
  if (!isOpportunity(row.noticeType)) {
    return false;
  }
  return isOpen(row.deadlineAt, now);
}

/**
 * A chunk the chunker could not locate in its source is stored as the empty
 * range [0, 0): it selects nothing, so a viewer opens the source without a
 * highlight rather than drawing one over words the passage does not say.
 */
export function isLocated(row: Pick<HitRow, 'charStart' | 'charEnd'>): boolean {
  return row.charEnd > row.charStart;
}

export const SNIPPET_CHARS = 280;

/** The passage as a result row shows it: whitespace collapsed, cut at a word. */
export function snippetOf(text: string, maxChars = SNIPPET_CHARS): string {
  const flat = text.replace(/\s+/gu, ' ').trim();
  if (flat.length <= maxChars) {
    return flat;
  }
  const cut = flat.slice(0, maxChars);
  const space = cut.lastIndexOf(' ');
  const head = space > maxChars / 2 ? cut.slice(0, space) : cut;
  return `${head.trimEnd()}…`;
}
