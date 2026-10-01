import { Worker } from 'node:worker_threads';

import type { DocumentFormat } from '@pintell/contracts';

import type { ExtractionOutcome } from './types.js';

export interface IsolationOptions {
  /** A parse still running after this is abandoned and the thread terminated. */
  readonly timeoutMs?: number;
  /** Old-space ceiling of the thread: a file that needs more fails on its own. */
  readonly maxHeapMb?: number;
  /** The thread entry; tests substitute their own. */
  readonly script?: URL;
}

export const EXTRACTION_THREAD_TIMEOUT_MS = 90_000;
export const EXTRACTION_THREAD_HEAP_MB = 384;

interface IsolatedJob<Input> {
  readonly script: URL;
  readonly input: Input;
  /** Who is parsing, for the failure detail ("the PDF parser"). */
  readonly parser: string;
}

interface ThreadJob<Input> extends IsolatedJob<Input> {
  readonly format: DocumentFormat;
}

/**
 * Runs one parse of untrusted bytes on a worker thread and answers with the
 * first outcome it posts. The thread is terminated at once, so whatever the
 * parser left behind dies with it; a crash, an overrun heap or a timeout is
 * `failed(detail)`, never a dead process or a stalled job.
 */
export function runIsolatedThread<Input, Output>(
  job: IsolatedJob<Input>,
  failed: (detail: string) => Output,
  options: IsolationOptions = {},
): Promise<Output> {
  const timeoutMs = options.timeoutMs ?? EXTRACTION_THREAD_TIMEOUT_MS;
  const worker = new Worker(options.script ?? job.script, {
    resourceLimits: { maxOldGenerationSizeMb: options.maxHeapMb ?? EXTRACTION_THREAD_HEAP_MB },
  });
  return new Promise((resolve) => {
    let settled = false;
    const settle = (outcome: Output): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
      void worker.terminate();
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
    worker.postMessage(job.input);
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
