import { Worker } from 'node:worker_threads';

import type { DocumentFormat } from '@pintell/contracts';

import { isolatedParses } from './thread-slots.js';
import type { ExtractionOutcome } from './types.js';

export interface IsolationOptions {
  /** A parse still running after this is abandoned and the thread terminated. */
  readonly timeoutMs?: number;
  /** Old-space ceiling of the thread: a file that needs more fails on its own. */
  readonly maxHeapMb?: number;
  /** The thread entry; tests substitute their own. */
  readonly script?: URL;
  /**
   * The caller is done with the bytes: they move to the thread instead of
   * being copied (one 60 MB document is then held once, not twice), and the
   * caller's view of them is empty afterwards. Bytes that share their buffer
   * with anything else are copied regardless.
   */
  readonly transfer?: boolean;
}

export const EXTRACTION_THREAD_TIMEOUT_MS = 90_000;
export const EXTRACTION_THREAD_HEAP_MB = 384;

interface IsolatedJob<Input> {
  readonly script: URL;
  readonly input: Input;
  /** Who is parsing, for the failure detail ("the PDF parser"). */
  readonly parser: string;
  /** The bytes the input carries, moved rather than copied when `transfer` is asked for. */
  readonly bytes?: Uint8Array;
}

/**
 * The buffer `bytes` may hand over: only one it spans whole. A view into a
 * shared buffer (Node's small-Buffer pool, a slice of a larger download) is
 * copied, since moving it would empty every other view of that buffer.
 */
export function transferable(bytes: Uint8Array): ArrayBuffer[] {
  const { buffer } = bytes;
  return buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === buffer.byteLength
    ? [buffer]
    : [];
}

interface ThreadJob<Input> extends IsolatedJob<Input> {
  readonly format: DocumentFormat;
}

/**
 * Runs one parse of untrusted bytes on a worker thread and answers with the
 * first outcome it posts. The thread is terminated at once, so whatever the
 * parser left behind dies with it; a crash, an overrun heap or a timeout is
 * `failed(detail)`, never a dead process or a stalled job. Threads take a
 * process-wide slot first (`isolatedParses`), so concurrent jobs cannot stack
 * thread heaps past the container's memory; the time limit starts with the
 * thread, not with the wait.
 */
export async function runIsolatedThread<Input, Output>(
  job: IsolatedJob<Input>,
  failed: (detail: string) => Output,
  options: IsolationOptions = {},
): Promise<Output> {
  const release = await isolatedParses.acquire();
  try {
    return await runThread(job, failed, options);
  } finally {
    release();
  }
}

function runThread<Input, Output>(
  job: IsolatedJob<Input>,
  failed: (detail: string) => Output,
  options: IsolationOptions,
): Promise<Output> {
  const timeoutMs = options.timeoutMs ?? EXTRACTION_THREAD_TIMEOUT_MS;
  const worker = new Worker(options.script ?? job.script, {
    resourceLimits: { maxOldGenerationSizeMb: options.maxHeapMb ?? EXTRACTION_THREAD_HEAP_MB },
  });
  const transfer =
    options.transfer === true && job.bytes !== undefined ? transferable(job.bytes) : [];
  return new Promise((resolve) => {
    let settled = false;
    const settle = (outcome: Output): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      // Answered once the thread is gone, so its slot is never given to the
      // next parse while this one's heap is still being torn down.
      const answer = (): void => {
        resolve(outcome);
      };
      worker.terminate().then(answer, answer);
    };
    const timer = setTimeout(() => {
      settle(failed(`${job.parser} did not finish within ${String(timeoutMs)} ms`));
    }, timeoutMs);
    worker.once('message', (outcome: Output) => {
      settle(outcome);
    });
    worker.once('error', (error: Error) => {
      settle(failed(`${job.parser} crashed: ${error.message}`));
    });
    worker.once('exit', (code: number) => {
      settle(failed(`${job.parser} exited (code ${String(code)}) without an answer`));
    });
    worker.postMessage(job.input, transfer);
  });
}

/** `runIsolatedThread` for a text extractor: a lost thread is a malformed file. */
export function runExtractionThread<Input>(
  job: ThreadJob<Input>,
  options: IsolationOptions = {},
): Promise<ExtractionOutcome> {
  return runIsolatedThread(
    job,
    (detail): ExtractionOutcome => ({
      kind: 'failed',
      format: job.format,
      reason: 'malformed',
      detail,
    }),
    options,
  );
}
