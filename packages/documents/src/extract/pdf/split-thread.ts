import { parentPort } from 'node:worker_threads';

import { transferable } from '../thread-runner.js';
import type { PdfSplitThreadInput } from './split-isolated.js';
import { type PdfSplitOutcome, splitPdf } from './split.js';

// The thread entry of `splitPdfIsolated`. The parent takes the first answer
// and terminates the thread, so nothing the parser leaves behind outlives it.
process.on('unhandledRejection', () => undefined);

function reply(outcome: PdfSplitOutcome): void {
  // The parts move back rather than being copied: a 50 MB scan is held once.
  const moved =
    outcome.kind === 'ok' ? outcome.parts.flatMap((part) => transferable(part.bytes)) : [];
  parentPort?.postMessage(outcome, [...new Set(moved)]);
}

parentPort?.once('message', (input: PdfSplitThreadInput) => {
  splitPdf(input.bytes, input.options).then(reply, (error: Error) => {
    reply({ kind: 'failed', detail: error.message });
  });
});
