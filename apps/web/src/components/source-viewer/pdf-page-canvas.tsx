'use client';

import { ensureError, type PdfBox } from '@pintell/contracts';
import { useEffect, useRef, useState } from 'react';

import { useNearViewport } from '@/lib/dom/viewport';
import {
  isRenderCancelled,
  renderPage,
  type PDFDocumentProxy,
  type RenderTask,
} from '@/lib/pdf/pdfjs';

export interface PageHighlight extends PdfBox {
  /** Anchor for scrolling (`data-highlight`). */
  id: string;
}

export interface PdfPageCanvasProps {
  pdf: PDFDocumentProxy | null;
  pageNumber: number;
  /** Page size in PDF points, from the server's geometry, so space is reserved before painting. */
  pageWidth: number;
  pageHeight: number;
  /** CSS pixels per PDF point. */
  scale: number;
  highlights: readonly PageHighlight[];
  /** Accessible name of the page image, e.g. "Page 3". */
  label: string;
  onRenderError: (error: Error) => void;
}

/**
 * One PDF page, painted only once it comes near the viewport (a bidding
 * document runs to hundreds of pages), with the located lines boxed on top
 * from the same points the server measured (top-left origin, no flip here).
 */
export function PdfPageCanvas({
  pdf,
  pageNumber,
  pageWidth,
  pageHeight,
  scale,
  highlights,
  label,
  onRenderError,
}: PdfPageCanvasProps) {
  const holder = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const near = useNearViewport(holder);
  const [painted, setPainted] = useState(false);

  useEffect(() => {
    if (pdf === null || !near || scale <= 0) {
      return;
    }
    const state = { cancelled: false };
    let task: RenderTask | null = null;
    pdf
      .getPage(pageNumber)
      .then(async (page) => {
        const target = canvas.current;
        if (state.cancelled || target === null) {
          return;
        }
        task = renderPage(page, target, scale);
        // A cancelled render rejects, so reaching this line means the page was drawn.
        await task.promise;
        setPainted(true);
      })
      .catch((caught: Error) => {
        const error = ensureError(caught);
        if (!state.cancelled && !isRenderCancelled(error)) {
          onRenderError(error);
        }
      });
    return () => {
      state.cancelled = true;
      task?.cancel();
    };
  }, [pdf, near, pageNumber, scale, onRenderError]);

  const width = pageWidth * scale;
  const height = pageHeight * scale;
  return (
    <div
      ref={holder}
      className="ring-border-strong relative mx-auto bg-white shadow-xs ring-1"
      style={{ width: width > 0 ? width : undefined, height: height > 0 ? height : undefined }}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        className={painted ? undefined : 'opacity-0'}
      />
      {highlights.map((box) => (
        <div
          key={box.id}
          data-highlight={box.id}
          aria-hidden="true"
          className="bg-warning/35 ring-warning pointer-events-none absolute rounded-[2px] ring-1"
          style={{
            left: box.x0 * scale,
            top: box.top * scale,
            width: Math.max((box.x1 - box.x0) * scale, 2),
            height: Math.max((box.bottom - box.top) * scale, 2),
          }}
        />
      ))}
    </div>
  );
}
