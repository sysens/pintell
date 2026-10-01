'use client';

import type { PdfSpan } from '@pintell/contracts';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { scrollWithin, useElementWidth } from '@/lib/dom/viewport';
import { usePdfDocument } from '@/lib/pdf/use-pdf-document';

import { PdfPageCanvas, type PageHighlight } from './pdf-page-canvas';
import { ViewerNote } from './viewer-note';

export interface PdfSourceLabels {
  page: (page: number) => string;
  loading: string;
  failed: string;
  notLocated: string;
}

export interface PdfSourceProps {
  documentId: string;
  pages: readonly { page: number; width: number; height: number }[];
  spans: readonly PdfSpan[];
  /** Span ids of the active requirement's quote; empty when nothing is selected or it was not located. */
  activeSpanIds: readonly string[];
  /** A requirement is selected but its quote could not be located in this document. */
  notLocated: boolean;
  labels: PdfSourceLabels;
}

const PADDING_PX = 24;

/** The tender document as the borrower laid it out, pages painted lazily, the quote boxed. */
export function PdfSource({
  documentId,
  pages,
  spans,
  activeSpanIds,
  notLocated,
  labels,
}: PdfSourceProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(container);
  const document = usePdfDocument(documentId);
  const [renderFailed, setRenderFailed] = useState(false);
  const onRenderError = useCallback(() => {
    setRenderFailed(true);
  }, []);

  const byPage = useMemo(() => {
    const active = new Set(activeSpanIds);
    const grouped = new Map<number, PageHighlight[]>();
    for (const span of spans) {
      if (active.has(span.spanId)) {
        const list = grouped.get(span.page) ?? [];
        list.push({
          id: span.spanId,
          x0: span.x0,
          top: span.top,
          x1: span.x1,
          bottom: span.bottom,
        });
        grouped.set(span.page, list);
      }
    }
    return grouped;
  }, [spans, activeSpanIds]);

  const widest = pages.reduce((max, page) => Math.max(max, page.width), 0);
  const scale = width > PADDING_PX && widest > 0 ? Math.min((width - PADDING_PX) / widest, 2) : 0;
  const first = activeSpanIds[0];

  // After layout, so the page placeholders have their final height: the first
  // located line, not the middle of the quote, is what the reader looks for.
  useLayoutEffect(() => {
    const box = container.current;
    if (first === undefined || box === null || scale === 0) {
      return;
    }
    const target = box.querySelector<HTMLElement>(`[data-highlight="${CSS.escape(first)}"]`);
    if (target !== null) {
      scrollWithin(box, target);
    }
  }, [first, scale]);

  const failed = document.status === 'failed' || renderFailed;
  return (
    <div ref={container} className="bg-muted/60 h-full overflow-y-auto overscroll-contain p-3">
      {notLocated ? <ViewerNote>{labels.notLocated}</ViewerNote> : null}
      {document.status === 'loading' ? (
        <p role="status" className="text-muted-foreground px-1 pb-2 text-xs">
          {labels.loading}
        </p>
      ) : null}
      {failed ? (
        <ViewerNote tone="error">{labels.failed}</ViewerNote>
      ) : (
        <div className="flex flex-col gap-3">
          {pages.map((page) => (
            <PdfPageCanvas
              key={page.page}
              pdf={document.status === 'ready' ? document.pdf : null}
              pageNumber={page.page}
              pageWidth={page.width}
              pageHeight={page.height}
              scale={scale}
              highlights={byPage.get(page.page) ?? []}
              label={labels.page(page.page)}
              onRenderError={onRenderError}
            />
          ))}
        </div>
      )}
    </div>
  );
}
