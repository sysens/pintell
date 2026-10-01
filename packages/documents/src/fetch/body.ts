export type CappedRead =
  | { readonly kind: 'complete'; readonly bytes: Buffer }
  | { readonly kind: 'too_large'; readonly received: number };

/**
 * Reads a byte stream, giving up as soon as it passes `maxBytes`.
 *
 * The cap applies to what is *read*, not to what was declared or already
 * buffered: a mis-linked archive (or a server that lies in Content-Length)
 * would otherwise be downloaded in full before being rejected. Leaving the loop
 * early calls the iterator's `return()`, which destroys the underlying socket
 * stream, so nothing more is pulled off the wire.
 */
export async function readCapped(
  source: AsyncIterable<Uint8Array>,
  maxBytes: number,
): Promise<CappedRead> {
  const chunks: Buffer[] = [];
  let received = 0;
  for await (const chunk of source) {
    if (!(chunk instanceof Uint8Array)) {
      throw new TypeError('response body yielded a non-binary chunk');
    }
    received += chunk.byteLength;
    if (received > maxBytes) {
      return { kind: 'too_large', received };
    }
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return { kind: 'complete', bytes: Buffer.concat(chunks, received) };
}
