import { parentPort } from 'node:worker_threads';

import type { DocxBlocksReply, DocxBlocksThreadInput } from './docx-isolated.js';
import { blocksFromDocx } from './html-blocks.js';

// The thread entry of `blocksFromDocxIsolated`: one file, one answer.
process.on('unhandledRejection', () => undefined);

function reply(answer: DocxBlocksReply): void {
  parentPort?.postMessage(answer);
}

parentPort?.once('message', (input: DocxBlocksThreadInput) => {
  blocksFromDocx(input.bytes).then(
    (blocks) => {
      reply({ ok: true, blocks });
    },
    (error: Error) => {
      reply({ ok: false, detail: error.message });
    },
  );
});
