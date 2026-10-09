import { describe, expect, it } from 'vitest';

import { blocksFromDocxIsolated } from './docx-isolated.js';

/** A stand-in thread entry: the protocol is under test, not mammoth. */
function thread(body: string): URL {
  const source = `import { parentPort } from 'node:worker_threads';\n${body}`;
  return new URL(`data:text/javascript,${encodeURIComponent(source)}`);
}

const BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);

describe('blocksFromDocxIsolated', () => {
  it('returns the blocks the thread read', async () => {
    const blocks = [{ text: 'Scope', kind: 'text', headingPath: [], level: 1 }];
    const script = thread(`parentPort.once('message', () => {
      parentPort.postMessage({ ok: true, blocks: ${JSON.stringify(blocks)} });
    });`);
    await expect(blocksFromDocxIsolated(BYTES, { script })).resolves.toEqual(blocks);
  });

  it('throws for a file the thread could not read, so the caller falls back', async () => {
    const script = thread(`parentPort.once('message', () => {
      parentPort.postMessage({ ok: false, detail: 'declares 900000000 uncompressed bytes' });
    });`);
    await expect(blocksFromDocxIsolated(BYTES, { script })).rejects.toThrow(
      'cannot read DOCX structure: declares 900000000 uncompressed bytes',
    );
  });

  it('turns an overrun heap or a crash into the same refusal, not a dead process', async () => {
    const script = thread(`parentPort.once('message', () => process.exit(134));`);
    await expect(blocksFromDocxIsolated(BYTES, { script })).rejects.toThrow(
      /the DOCX reader exited \(code 134\)/,
    );
  });
});
