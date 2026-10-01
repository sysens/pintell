'use client';

import { ensureError } from '@pintell/contracts';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useApiClient } from '@/lib/api/browser';

import { openPdf, type PDFDocumentProxy } from './pdfjs';

/** Storage refused the presigned download (expired link, missing object). */
export class DocumentDownloadError extends Error {
  override readonly name = 'DocumentDownloadError';
  readonly status: number;

  constructor(status: number) {
    super(`The document could not be downloaded (HTTP ${String(status)})`);
    this.status = status;
  }
}

export type PdfDocumentState =
  | { status: 'loading' }
  | { status: 'ready'; pdf: PDFDocumentProxy }
  | { status: 'failed'; error: Error };

/**
 * A private or mirrored document as a PDF.js document. The bytes come through
 * a short-lived presigned URL (`GET /documents/:id/file`) and are cached for
 * a while, so reopening a citation does not download the file again; each
 * mount opens its own PDF.js document (the worker takes the buffer) and
 * destroys it on unmount. Key the consumer by document id.
 */
export function usePdfDocument(documentId: string): PdfDocumentState {
  const api = useApiClient();
  const bytes = useQuery({
    queryKey: ['document-bytes', documentId],
    queryFn: async ({ signal }) => {
      const file = await api.documents.fileUrl(documentId, { signal });
      const response = await fetch(file.url, { signal });
      if (!response.ok) {
        throw new DocumentDownloadError(response.status);
      }
      return response.arrayBuffer();
    },
    staleTime: 10 * 60_000,
    gcTime: 10 * 60_000,
  });
  const [opened, setOpened] = useState<PdfDocumentState>({ status: 'loading' });

  useEffect(() => {
    if (bytes.data === undefined) {
      return;
    }
    let cancelled = false;
    let document: PDFDocumentProxy | null = null;
    // A copy: PDF.js transfers the buffer to its worker, which would detach the cached one.
    openPdf(bytes.data.slice(0)).then(
      (loaded) => {
        document = loaded;
        if (cancelled) {
          void loaded.loadingTask.destroy();
        } else {
          setOpened({ status: 'ready', pdf: loaded });
        }
      },
      (caught: Error) => {
        if (!cancelled) {
          setOpened({ status: 'failed', error: ensureError(caught) });
        }
      },
    );
    return () => {
      cancelled = true;
      if (document !== null) {
        void document.loadingTask.destroy();
      }
    };
  }, [bytes.data]);

  if (bytes.error !== null) {
    return { status: 'failed', error: bytes.error };
  }
  return opened;
}
