import { describe, expect, it } from 'vitest';

import { S3_ERROR, scriptedStore } from '../__fixtures__/s3.js';
import { inspectStoredImage, readImageHeader } from './stored-image.js';

// Signature, then IHDR: 640 × 480, 8-bit RGBA.
const PNG_HEADER = Buffer.from('89504e470d0a1a0a0000000d4948445200000280000001e00806000000', 'hex');

function chunked(parts: readonly Uint8Array[]): {
  source: AsyncIterable<Uint8Array>;
  pulled: () => number;
} {
  let pulled = 0;
  return {
    source: {
      async *[Symbol.asyncIterator]() {
        for (const part of parts) {
          pulled += 1;
          await Promise.resolve();
          yield part;
        }
      },
    },
    pulled: () => pulled,
  };
}

describe('readImageHeader', () => {
  it('stops pulling as soon as the header has been read', async () => {
    const { source, pulled } = chunked([
      PNG_HEADER.subarray(0, 10),
      PNG_HEADER.subarray(10),
      Buffer.alloc(4096),
      Buffer.alloc(4096),
    ]);
    await expect(readImageHeader(source, 1024 * 1024)).resolves.toMatchObject({
      format: 'png',
      width: 640,
      height: 480,
    });
    expect(pulled()).toBe(2);
  });

  it('gives up at the byte cap and on a signature that matches nothing', async () => {
    const jpegStart = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff]);
    const capped = chunked([jpegStart, Buffer.alloc(8192), Buffer.alloc(8192)]);
    await expect(readImageHeader(capped.source, 4096)).resolves.toBeNull();
    expect(capped.pulled()).toBe(2);

    const html = chunked([Buffer.from('<html><script>alert(1)</script>'), Buffer.alloc(10)]);
    await expect(readImageHeader(html.source, 4096)).resolves.toBeNull();
    expect(html.pulled()).toBe(1);
  });

  it('answers null for a stream that ends inside the header', async () => {
    await expect(
      readImageHeader(chunked([PNG_HEADER.subarray(0, 20)]).source, 4096),
    ).resolves.toBeNull();
  });
});

describe('inspectStoredImage', () => {
  it('decides by the stored bytes, whatever type the object was uploaded with', async () => {
    const { store } = scriptedStore(() => ({
      statusCode: 200,
      headers: { 'content-type': 'image/jpeg' },
      body: PNG_HEADER,
    }));
    await expect(inspectStoredImage(store, 'k', 5_000_000)).resolves.toEqual({
      ok: true,
      image: { format: 'png', contentType: 'image/png', width: 640, height: 480 },
    });
  });

  it('reports a missing object and bytes that are no image', async () => {
    const missing = scriptedStore(() => ({ statusCode: 404, body: S3_ERROR('NoSuchKey') }));
    await expect(inspectStoredImage(missing.store, 'k', 100)).resolves.toEqual({
      ok: false,
      reason: 'missing',
    });
    const svg = scriptedStore(() => ({
      statusCode: 200,
      headers: { 'content-type': 'image/png' },
      body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
    }));
    await expect(inspectStoredImage(svg.store, 'k', 100)).resolves.toEqual({
      ok: false,
      reason: 'not_an_image',
    });
  });
});
