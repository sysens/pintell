import { type IsolationOptions, runExtractionThread } from '../thread-runner.js';
import type { ExtractionOutcome } from '../types.js';

export type LegacyOfficeFormat = 'doc' | 'xls';

/** What the thread is sent; it answers with one `ExtractionOutcome`. */
export interface LegacyOfficeThreadInput {
  readonly bytes: Uint8Array;
  readonly maxChars: number;
  readonly format: LegacyOfficeFormat;
}

/**
 * `extractDoc` or `extractXls` on a worker thread, under the same heap
 * ceiling, time limit and first-answer rule as the PDF parser: both parse a
 * binary format from untrusted senders.
 */
export function extractLegacyOfficeIsolated(
  bytes: Uint8Array,
  format: LegacyOfficeFormat,
  maxChars: number,
  options: IsolationOptions = {},
): Promise<ExtractionOutcome> {
  const input: LegacyOfficeThreadInput = { bytes, maxChars, format };
  return runExtractionThread(
    {
      script: new URL('./office-thread.js', import.meta.url),
      input,
      parser: format === 'doc' ? 'the DOC parser' : 'the XLS parser',
      format,
      bytes,
    },
    options,
  );
}
