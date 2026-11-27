import { type IsolationOptions, runIsolatedThread } from '../thread-runner.js';
import type { PdfSplitOptions, PdfSplitOutcome } from './split.js';

/** What the thread is sent; it answers with one `PdfSplitOutcome`. */
export interface PdfSplitThreadInput {
  readonly bytes: Uint8Array;
  readonly options: PdfSplitOptions;
}

/**
 * `splitPdf` on a worker thread (`runIsolatedThread`), for the same reason
 * the text extractor runs on one: the bytes are untrusted, and a parser that
 * hangs or exhausts its heap on them must cost one file, not the process.
 */
export function splitPdfIsolated(
  bytes: Uint8Array,
  options: PdfSplitOptions,
  isolation: IsolationOptions = {},
): Promise<PdfSplitOutcome> {
  const input: PdfSplitThreadInput = { bytes, options };
  return runIsolatedThread(
    {
      script: new URL('./split-thread.js', import.meta.url),
      input,
      parser: 'the PDF splitter',
      bytes,
    },
    (detail): PdfSplitOutcome => ({ kind: 'failed', detail }),
    isolation,
  );
}
