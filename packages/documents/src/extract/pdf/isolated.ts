import { type IsolationOptions, runExtractionThread } from '../thread-runner.js';
import type { ExtractionOutcome } from '../types.js';

/** What the thread is sent; it answers with one `ExtractionOutcome`. */
export interface PdfThreadInput {
  readonly bytes: Uint8Array;
  readonly maxChars: number;
}

/**
 * `extractPdf` on a worker thread (`runExtractionThread`). pdf.js parses
 * hostile input: a damaged cross-reference table leaves rejections it never
 * handles (a World Bank audit report took the whole worker down that way),
 * and a large file holds the event loop long enough for BullMQ to call its
 * jobs stalled.
 */
export function extractPdfIsolated(
  bytes: Uint8Array,
  maxChars: number,
  options: IsolationOptions = {},
): Promise<ExtractionOutcome> {
  const input: PdfThreadInput = { bytes, maxChars };
  return runExtractionThread(
    {
      script: new URL('./pdf-thread.js', import.meta.url),
      input,
      parser: 'the PDF parser',
      format: 'pdf',
      bytes,
    },
    options,
  );
}
