import { parentPort } from 'node:worker_threads';

import type { ArchiveThreadInput } from './expand.js';
import { expandWithSevenZip } from './seven-zip.js';

// The thread entry of `expandArchive({ isolate: true })`: one archive, one answer.
process.on('unhandledRejection', () => undefined);

parentPort?.once('message', (input: ArchiveThreadInput) => {
  void expandWithSevenZip(input.bytes, input.limits).then((outcome) => {
    // The members' buffers move to the caller instead of being copied.
    const transfer =
      outcome.kind === 'expanded'
        ? outcome.members.flatMap(({ bytes }) =>
            bytes.buffer instanceof ArrayBuffer ? [bytes.buffer] : [],
          )
        : [];
    parentPort?.postMessage(outcome, transfer);
  });
});
