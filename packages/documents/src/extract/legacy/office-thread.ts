import { parentPort } from 'node:worker_threads';

import type { ExtractionOutcome } from '../types.js';
import { extractDoc } from './doc.js';
import type { LegacyOfficeThreadInput } from './isolated.js';
import { extractXls } from './xls.js';

// The thread entry of `extractLegacyOfficeIsolated`: one file, one answer.
process.on('unhandledRejection', () => undefined);

function reply(outcome: ExtractionOutcome): void {
  parentPort?.postMessage(outcome);
}

parentPort?.once('message', (input: LegacyOfficeThreadInput) => {
  if (input.format === 'doc') {
    extractDoc(input.bytes, input.maxChars).then(reply, (error: Error) => {
      reply({ kind: 'failed', format: 'doc', reason: 'malformed', detail: error.message });
    });
  } else {
    reply(extractXls(input.bytes, input.maxChars));
  }
});
