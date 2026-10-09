import { describe, expect, it } from 'vitest';

import { readCapped } from './body.js';

function chunkSource(
  chunks: number,
  size: number,
): { source: AsyncIterable<Uint8Array>; pulled: () => number; closed: () => boolean } {
  let pulled = 0;
  let closed = false;
  async function* generate(): AsyncGenerator<Uint8Array> {
    try {
      for (let index = 0; index < chunks; index += 1) {
        pulled += 1;
        await Promise.resolve();
        yield new Uint8Array(size).fill(0x61);
      }
    } finally {
      closed = true;
    }
  }
  return { source: generate(), pulled: () => pulled, closed: () => closed };
}

describe('readCapped', () => {
  it('returns the whole body when it fits', async () => {
    const { source } = chunkSource(4, 10);
    const result = await readCapped(source, 40);
    expect(result.kind).toBe('complete');
    expect(result.kind === 'complete' ? result.bytes.length : 0).toBe(40);
  });

  it('stops pulling as soon as the cap is passed and closes the stream', async () => {
    const { source, pulled, closed } = chunkSource(1000, 1024);
    const result = await readCapped(source, 4096);
    expect(result).toEqual({ kind: 'too_large', received: 5 * 1024 });
    expect(pulled()).toBe(5);
    expect(closed()).toBe(true);
  });

  it('reads a declared length straight into one buffer of that size', async () => {
    const { source } = chunkSource(4, 10);
    const result = await readCapped(source, 100, 40);
    expect(result.kind === 'complete' ? result.bytes : null).toEqual(Buffer.alloc(40, 0x61));
    // The buffer is the body's own, so it can move to a parsing thread whole.
    expect(result.kind === 'complete' ? result.bytes.buffer.byteLength : 0).toBe(40);
  });

  it('returns only what arrived when the body is shorter than declared', async () => {
    const { source } = chunkSource(2, 10);
    const result = await readCapped(source, 100, 40);
    expect(result.kind === 'complete' ? result.bytes : null).toEqual(Buffer.alloc(20, 0x61));
  });

  it('keeps reading a body longer than declared, up to the cap', async () => {
    const { source } = chunkSource(5, 10);
    expect(await readCapped(source, 100, 25)).toEqual({
      kind: 'complete',
      bytes: Buffer.alloc(50, 0x61),
    });
    const { source: endless } = chunkSource(1000, 10);
    expect(await readCapped(endless, 100, 25)).toEqual({ kind: 'too_large', received: 110 });
  });

  it('handles an empty body', async () => {
    const { source } = chunkSource(0, 1);
    const result = await readCapped(source, 10);
    expect(result.kind === 'complete' ? result.bytes.length : -1).toBe(0);
  });
});
