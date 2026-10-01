import type {
  PdfPage,
  PdfSpan,
  PdfUnavailableReason,
  SourceViewerPayload,
  TextRange,
} from '@pintell/contracts';
import type {
  EvidenceRow,
  SourceCandidate,
  SourcePayload,
  SourceProblem,
  SpanLine,
} from '@pintell/domain/compliance';

/** The contract's reasons are the reader's: a missing file and a failed parse both mean "not indexed". */
const UNAVAILABLE: Readonly<Record<SourceProblem, PdfUnavailableReason>> = {
  not_a_pdf: 'not_a_pdf',
  no_text_layer: 'no_text_layer',
  file_missing: 'not_indexed',
  parser_unavailable: 'not_indexed',
};

const point = (value: number): number => (Number.isFinite(value) ? Math.max(0, value) : 0);

function toSpan(span: SpanLine): PdfSpan {
  return {
    spanId: span.spanId,
    page: span.page,
    text: span.text,
    x0: point(span.x0),
    top: point(span.top),
    x1: point(span.x1),
    bottom: point(span.bottom),
  };
}

/** One entry per page, from the size every line of it repeats. */
function pagesOf(spans: readonly SpanLine[]): PdfPage[] {
  const pages = new Map<number, PdfPage>();
  for (const span of spans) {
    if (!pages.has(span.page) && span.pageWidth > 0 && span.pageHeight > 0) {
      pages.set(span.page, { page: span.page, width: span.pageWidth, height: span.pageHeight });
    }
  }
  return [...pages.values()].sort((left, right) => left.page - right.page);
}

export const EMPTY_VIEWER: SourceViewerPayload = {
  mode: 'text',
  documentId: null,
  title: null,
  text: '',
  blocks: [],
  ranges: [],
  pdfUnavailableReason: null,
};

/**
 * The domain payload as the contract's two exclusive shapes. PDF: the line
 * index and, per requirement, the span ids its quote covers. Text: the
 * canonical string, its paragraphs, and each quote as absolute half-open
 * offsets into that same string — so a paragraph boundary and a highlight
 * can never disagree. A requirement absent from both is one whose quote was
 * not located: a normal state, never an error.
 */
export function toSourceViewer(
  source: SourceCandidate | null,
  payload: SourcePayload,
  rows: readonly EvidenceRow[],
  title: string | null,
): SourceViewerPayload {
  if (source === null) {
    return EMPTY_VIEWER;
  }
  const quotes = new Map(rows.map((row) => [row.id, row.evidenceQuote]));
  if (payload.spans.length > 0 && payload.documentId !== null) {
    const pages = pagesOf(payload.spans);
    const onPages = new Set(pages.map((page) => page.page));
    return {
      mode: 'pdf',
      documentId: payload.documentId,
      title,
      pages,
      spans: payload.spans.filter((span) => onPages.has(span.page)).map(toSpan),
      highlights: Object.entries(payload.highlights).flatMap(([requirementId, spanIds]) =>
        spanIds.length === 0
          ? []
          : [{ requirementId, spanIds: [...spanIds], quote: quotes.get(requirementId) ?? '' }],
      ),
    };
  }
  const ranges: TextRange[] = Object.entries(payload.ranges).flatMap(([requirementId, hits]) =>
    hits.flatMap(([blockIndex, start, end]) => {
      const block = source.blocks[blockIndex];
      return block === undefined
        ? []
        : [{ requirementId, start: block.start + start, end: block.start + end }];
    }),
  );
  return {
    mode: 'text',
    documentId: payload.documentId,
    title,
    text: source.text,
    blocks: source.blocks.map((block) => ({ tag: block.tag, start: block.start, end: block.end })),
    ranges,
    pdfUnavailableReason:
      payload.source === 'document' && payload.problem !== null
        ? UNAVAILABLE[payload.problem]
        : null,
  };
}
