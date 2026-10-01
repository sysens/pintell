import { parentPort } from 'node:worker_threads';

import type { ExtractionOutcome } from '../types.js';
import type { PdfThreadInput } from './isolated.js';
import { extractPdf } from './pdf.js';

// The thread entry of `extractPdfIsolated`. pdf.js can leave rejections behind
// on a damaged file (a cross-reference entry it gave up on). On this thread
// they are noise: the parent takes the first answer and terminates the thread.
process.on('unhandledRejection', () => undefined);

function reply(outcome: ExtractionOutcome): void {
  parentPort?.postMessage(outcome);
}

parentPort?.once('message', (input: PdfThreadInput) => {
  extractPdf(input.bytes, input.maxChars).then(reply, (error: Error) => {
    reply({ kind: 'failed', format: 'pdf', reason: 'malformed', detail: error.message });
  });
});
