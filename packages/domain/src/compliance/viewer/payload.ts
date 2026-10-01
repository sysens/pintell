import type { BlockTag } from '../../text/html.js';
import { locateAll, type SpanLine } from './locator.js';
import type { RangeHit, SourceCandidate, SourceKind } from './source.js';

/**
 * Everything the split view needs, in one payload: the source, and where each
 * criterion's quote sits in it. The two location shapes are exclusive —
 * `highlights` (span ids on a rendered PDF page) or `ranges` (character
 * ranges in text blocks) — so a client renders whichever it was given and is
 * never handed both for one row.
 */

/** Why a document shows text rather than page rectangles; each is rendered differently. */
export type SourceProblem = 'not_a_pdf' | 'file_missing' | 'no_text_layer' | 'parser_unavailable';

/** A requirement row as the viewer needs it. */
export interface EvidenceRow {
  readonly id: string;
  readonly evidenceQuote: string;
}

/** The chosen PDF's line index, or why there is none — obtained by the caller (storage is I/O). */
export type PageIndex =
  { readonly spans: readonly SpanLine[] } | { readonly problem: SourceProblem };

export interface SourcePayload {
  readonly source: SourceKind | null;
  readonly documentId: string | null;
  readonly isPdf: boolean;
  readonly blocks: readonly { readonly tag: BlockTag; readonly text: string }[];
  /** Keyed by requirement id; rows with no match are absent. */
  readonly ranges: Readonly<Record<string, readonly RangeHit[]>>;
  readonly spans: readonly SpanLine[];
  /** Keyed by requirement id; rows with no match are absent. */
  readonly highlights: Readonly<Record<string, readonly string[]>>;
  readonly problem: SourceProblem | null;
}

export const EMPTY_SOURCE: SourcePayload = {
  source: null,
  documentId: null,
  isPdf: false,
  blocks: [],
  ranges: {},
  spans: [],
  highlights: {},
  problem: null,
};

/** Whether the caller should load (or build) the chosen document's PDF line index. */
export function needsPageIndex(source: SourceCandidate | null): boolean {
  return source !== null && source.input.kind === 'document' && source.input.isPdf;
}

function quotes(rows: readonly EvidenceRow[]): [string, string][] {
  return rows
    .filter((row) => row.evidenceQuote.trim() !== '')
    .map((row) => [row.id, row.evidenceQuote]);
}

/**
 * Builds the viewer payload for a chosen source.
 *
 * A PDF that indexes but locates nothing falls through to its own text rather
 * than rendering a page with no highlight on it: the source was chosen on its
 * text's score, so the text is what was promised, and two PDF parsers split
 * hyphenation and table cells differently often enough for this to matter.
 */
export function sourcePayload(
  source: SourceCandidate | null,
  rows: readonly EvidenceRow[],
  index: PageIndex | null,
): SourcePayload {
  if (source === null) {
    return EMPTY_SOURCE;
  }
  const head = {
    ...EMPTY_SOURCE,
    source: source.input.kind,
    documentId: source.input.documentId,
    isPdf: source.input.isPdf,
  };
  let problem: SourceProblem | null = null;
  if (source.input.kind === 'document' && !source.input.isPdf) {
    problem = 'not_a_pdf';
  } else if (needsPageIndex(source) && index !== null) {
    if ('problem' in index) {
      problem = index.problem;
    } else if (index.spans.length === 0) {
      problem = 'no_text_layer';
    } else {
      const highlights = locateAll(quotes(rows), index.spans);
      if (Object.keys(highlights).length > 0 || rows.length === 0) {
        return { ...head, spans: index.spans, highlights };
      }
    }
  }
  const ranges = new Map<string, readonly RangeHit[]>();
  for (const [id, quote] of quotes(rows)) {
    const hits = source.find(quote);
    if (hits.length > 0) {
      ranges.set(id, hits);
    }
  }
  return { ...head, blocks: source.blockTexts(), ranges: Object.fromEntries(ranges), problem };
}
