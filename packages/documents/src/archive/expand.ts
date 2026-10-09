import { type IsolationOptions, runIsolatedThread } from '../extract/thread-runner.js';
import { expandWithSevenZip } from './seven-zip.js';
import { type ArchiveLimits, type ArchiveOutcome, DEFAULT_ARCHIVE_LIMITS } from './types.js';

/** What the thread is sent; it answers with one `ArchiveOutcome`. */
export interface ArchiveThreadInput {
  readonly bytes: Uint8Array;
  readonly limits: ArchiveLimits;
}

/** Opening an archive inflates many files; it gets longer than one document's parse. */
export const ARCHIVE_THREAD_TIMEOUT_MS = 180_000;

export interface ExpandOptions extends IsolationOptions {
  readonly limits?: ArchiveLimits;
  /** Opens it on a worker thread under a time limit; the harvester always does. */
  readonly isolate?: boolean;
}

/**
 * The documents inside an archive, taken out under `limits`. Isolated, 7-Zip
 * runs on its own thread, so a hostile archive that hangs or exhausts memory
 * costs that thread only and comes back as `failed`.
 */
export function expandArchive(
  bytes: Uint8Array,
  options: ExpandOptions = {},
): Promise<ArchiveOutcome> {
  const limits = options.limits ?? DEFAULT_ARCHIVE_LIMITS;
  if (options.isolate !== true) {
    return expandWithSevenZip(bytes, limits);
  }
  const input: ArchiveThreadInput = { bytes, limits };
  return runIsolatedThread(
    { script: new URL('./archive-thread.js', import.meta.url), input, parser: '7-Zip', bytes },
    (detail): ArchiveOutcome => ({ kind: 'failed', reason: 'malformed', detail }),
    { timeoutMs: ARCHIVE_THREAD_TIMEOUT_MS, ...options },
  );
}
