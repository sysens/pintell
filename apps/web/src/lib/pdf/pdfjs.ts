'use client';

import type * as PdfJsModule from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';

type PdfJs = typeof PdfJsModule;

let loading: Promise<PdfJs> | null = null;

/**
 * PDF.js, imported on first use and once per session: it is the largest thing
 * the product could ship, and only the source pane and the citation dock need
 * it. The worker is started from the package's own module worker through
 * `new URL(…, import.meta.url)` (the pattern `pdfjs-dist/webpack.mjs` uses),
 * so the bundler emits it as a same-origin asset and the CSP's `worker-src
 * 'self'` covers it; handing PDF.js a port rather than `workerSrc` avoids its
 * silent "fake worker" fallback (the legacy `.mjs` MIME-type failure).
 */
export function loadPdfJs(): Promise<PdfJs> {
  loading ??= import('pdfjs-dist').then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(
      new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url),
      { type: 'module' },
    );
    return pdfjs;
  });
  return loading;
}

/** Opens a document from bytes read through a presigned URL (never a URL PDF.js would fetch itself). */
export async function openPdf(bytes: ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfJs();
  return pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
}

/**
 * Draws one page at `scale` CSS pixels per PDF point, sharp on every screen.
 * The device-pixel ratio goes to PDF.js as a render `transform`: setting it on
 * the context first looks equivalent and is not — the renderer installs the
 * viewport transform over it, so the page was drawn at 1× into a 2× bitmap
 * and came out blank on retina screens (legacy bug).
 */
export function renderPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  scale: number,
): RenderTask {
  const viewport = page.getViewport({ scale });
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(viewport.width * ratio);
  canvas.height = Math.floor(viewport.height * ratio);
  canvas.style.width = `${String(viewport.width)}px`;
  canvas.style.height = `${String(viewport.height)}px`;
  return page.render({
    canvas,
    viewport,
    transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
  });
}

/** A render stopped because the page scrolled away or re-rendered: the normal way a render ends early. */
export function isRenderCancelled(error: Error): boolean {
  return error.name === 'RenderingCancelledException' || error.name === 'AbortException';
}

export type { PDFDocumentProxy, PDFPageProxy, RenderTask };
