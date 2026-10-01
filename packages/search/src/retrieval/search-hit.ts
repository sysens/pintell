import type { ChatPassage } from '@pintell/ai/chat';
import type {
  ChatSource,
  ChunkSourceType,
  Citation,
  ConsultingSubcategory,
  SearchResult,
  TenderCategory,
} from '@pintell/contracts';

import type { AssembledHit, MatchSource } from './assemble.js';
import { isLocated, snippetOf, titleOf } from './hit-row.js';
import type { PdfLocation } from './spans.js';

/** One retrieved passage with everything the citation dock needs. */
export interface SearchHit {
  chunkId: string;
  sourceType: ChunkSourceType;
  noticeId: string | null;
  documentId: string | null;
  /** From an organization's private upload; only ever returned to that organization. */
  isPrivate: boolean;
  title: string;
  /** The whole passage, as indexed. */
  content: string;
  snippet: string;
  page: number | null;
  /** Offsets into the source's canonical text, half-open. */
  charStart: number;
  charEnd: number;
  /** False when the chunker could not place the passage; the range is then empty. */
  located: boolean;
  /** "Section 3 › Qualification" for structurally chunked documents. */
  headingPath: string | null;
  /** PDF passages whose lines were found in the span index; null otherwise. */
  pdf: PdfLocation | null;
  isAward: boolean;
  category: TenderCategory | null;
  subcategory: ConsultingSubcategory | null;
  /** Whether the passage's tender takes bids now; null when unknown. */
  tenderOpen: boolean | null;
  /** Orders this response only; never compare across responses. */
  score: number;
  /** Cosine similarity, when the dense arm found the passage. */
  similarity: number | null;
  /** 1-based rank in each arm that returned the passage, so an order can be reproduced by hand. */
  ranks: { dense: number | null; lexical: number | null };
  matchedBy: MatchSource[];
}

export function toSearchHit(hit: AssembledHit, pdf: PdfLocation | null): SearchHit {
  const { row } = hit;
  return {
    chunkId: row.id,
    sourceType: row.sourceType,
    noticeId: row.noticeId,
    documentId: row.documentId,
    isPrivate: row.ownerOrganizationId !== null,
    title: titleOf(row),
    content: row.text,
    snippet: snippetOf(row.text),
    page: row.page,
    charStart: row.charStart,
    charEnd: row.charEnd,
    located: isLocated(row),
    headingPath: row.headingPath,
    pdf,
    isAward: row.isAward,
    category: row.category,
    subcategory: row.subcategory,
    tenderOpen: hit.tenderOpen,
    score: hit.score,
    similarity: hit.similarity,
    ranks: hit.ranks,
    matchedBy: hit.matchedBy,
  };
}

/**
 * The citation a hit opens: line boxes for a PDF passage whose lines were
 * found, otherwise the passage's offsets in its source text.
 */
export function citationFor(hit: SearchHit): Citation {
  if (hit.pdf !== null && hit.documentId !== null && hit.pdf.boxes.length > 0) {
    return {
      kind: 'pdf',
      documentId: hit.documentId,
      page: hit.pdf.page,
      pageWidth: hit.pdf.pageWidth,
      pageHeight: hit.pdf.pageHeight,
      boxes: hit.pdf.boxes,
    };
  }
  return {
    kind: 'text',
    chunkId: hit.chunkId,
    documentId: hit.documentId,
    start: hit.charStart,
    end: hit.charEnd,
  };
}

/** `POST /v1/search` result row. */
export function toSearchResult(hit: SearchHit): SearchResult {
  return {
    chunkId: hit.chunkId,
    sourceType: hit.sourceType,
    noticeId: hit.noticeId,
    documentId: hit.documentId,
    title: hit.title,
    snippet: hit.snippet,
    page: hit.page,
    score: hit.score,
    citation: citationFor(hit),
  };
}

/** The passage as the ai package's chat request builder reads it. */
export function toChatPassage(hit: SearchHit): ChatPassage {
  return {
    id: hit.chunkId,
    noticeId: hit.noticeId,
    title: hit.title,
    content: hit.content,
    sourceType: hit.sourceType,
    tenderOpen: hit.tenderOpen,
  };
}

/** The stored and streamed source entry at `index` of an answer's source list. */
export function toChatSource(hit: SearchHit, index: number): ChatSource {
  return {
    index,
    type: hit.sourceType,
    noticeId: hit.noticeId,
    documentId: hit.documentId,
    chunkId: hit.chunkId,
    title: hit.title,
    page: hit.page,
    snippet: hit.snippet,
    citation: citationFor(hit),
  };
}
