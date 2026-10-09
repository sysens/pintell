export type CappedRead =
  | { readonly kind: 'complete'; readonly bytes: Buffer }
  | { readonly kind: 'too_large'; readonly received: number };

/** A declared length the body may be read straight into: positive and within the cap. */
function exactLength(declared: number | undefined, maxBytes: number): number | null {
  return declared !== undefined && Number.isSafeInteger(declared) && declared > 0
    ? Math.min(declared, maxBytes)
    : null;
}

/**
 * Reads a byte stream, giving up as soon as it passes `maxBytes`.
 *
 * The cap applies to what is *read*, not to what was declared or already
 * buffered: a mis-linked archive (or a server that lies in Content-Length)
 * would otherwise be downloaded in full before being rejected. Leaving the loop
 * early calls the iterator's `return()`, which destroys the underlying socket
 * stream, so nothing more is pulled off the wire.
 *
 * With a declared length the body is copied into one buffer of that size as
 * it arrives, each chunk free to go at once; joining the chunks at the end
 * would hold every byte twice at the peak — 120 MB for a 60 MB document, per
 * concurrent fetch. A body longer than declared still reads to the cap, the
 * surplus joined the old way; a shorter one is returned as what arrived.
 */
export async function readCapped(
  source: AsyncIterable<Uint8Array>,
  maxBytes: number,
  declaredBytes?: number,
): Promise<CappedRead> {
  const length = exactLength(declaredBytes, maxBytes);
  // Never from the shared pool: the body owns its buffer and can move to a thread whole.
  const exact = length === null ? null : Buffer.allocUnsafeSlow(length);
  const surplus: Buffer[] = [];
  let received = 0;
  for await (const chunk of source) {
    if (!(chunk instanceof Uint8Array)) {
      throw new TypeError('response body yielded a non-binary chunk');
    }
    const at = received;
    received += chunk.byteLength;
    if (received > maxBytes) {
      return { kind: 'too_large', received };
    }
    const fits = exact === null ? 0 : Math.max(0, Math.min(chunk.byteLength, exact.length - at));
    if (exact !== null && fits > 0) {
      exact.set(chunk.subarray(0, fits), at);
    }
    if (fits < chunk.byteLength) {
      const rest = chunk.subarray(fits);
      surplus.push(Buffer.isBuffer(rest) ? rest : Buffer.from(rest));
    }
  }
  if (exact === null) {
    return { kind: 'complete', bytes: Buffer.concat(surplus, received) };
  }
  if (surplus.length === 0) {
    // Never the unwritten tail of the allocation: only what arrived.
    return {
      kind: 'complete',
      bytes: received === exact.length ? exact : exact.subarray(0, received),
    };
  }
  return { kind: 'complete', bytes: Buffer.concat([exact, ...surplus], received) };
}
