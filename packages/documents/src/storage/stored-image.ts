import { type ImageHeader, probeImage } from './image-header.js';
import type { ObjectStore } from './object-store.js';

export type StoredImageInspection =
  | { readonly ok: true; readonly image: ImageHeader }
  | { readonly ok: false; readonly reason: 'missing' | 'not_an_image' };

/**
 * Reads a byte stream only until `probeImage` has an answer, and never past
 * `maxBytes`. Leaving the loop early calls the iterator's `return()`, which
 * destroys the stream, so nothing more is pulled from storage.
 */
export async function readImageHeader(
  source: AsyncIterable<Uint8Array>,
  maxBytes: number,
): Promise<ImageHeader | null> {
  let buffered = Buffer.alloc(0);
  for await (const chunk of source) {
    if (!(chunk instanceof Uint8Array)) {
      throw new TypeError('object body yielded a non-binary chunk');
    }
    buffered = Buffer.concat([buffered, chunk]).subarray(0, maxBytes);
    const probe = probeImage(buffered);
    if (probe.status === 'image') {
      return probe.header;
    }
    if (probe.status === 'invalid' || buffered.length >= maxBytes) {
      return null;
    }
  }
  return null;
}

/**
 * What a stored object really is, decided by its bytes and never by the type
 * it was uploaded with. Only the header is transferred: a 5 MB photo usually
 * costs a few kilobytes.
 */
export async function inspectStoredImage(
  store: Pick<ObjectStore, 'getObjectStream'>,
  key: string,
  maxBytes: number,
): Promise<StoredImageInspection> {
  const object = await store.getObjectStream(key);
  if (object === null) {
    return { ok: false, reason: 'missing' };
  }
  const image = await readImageHeader(object.body, maxBytes);
  return image === null ? { ok: false, reason: 'not_an_image' } : { ok: true, image };
}
