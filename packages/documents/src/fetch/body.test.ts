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

  it('handles an empty body', async () => {
    const { source } = chunkSource(0, 1);
    const result = await readCapped(source, 10);
    expect(result.kind === 'complete' ? result.bytes.length : -1).toBe(0);
  });
});
