import type { Dispatcher } from 'undici';

type ResponseHeaders = Dispatcher.ResponseData['headers'];
type ResponseBody = Dispatcher.ResponseData['body'];

/** Raised inside the read loop when a body passes the cap; the client maps it to `too_large`. */
export class BodyTooLargeError extends Error {
  constructor(readonly limitBytes: number) {
    super(`response body exceeds ${limitBytes} bytes`);
    this.name = 'BodyTooLargeError';
  }
}

/** First value of a response header, lower-case name. */
export function headerValue(headers: ResponseHeaders, name: string): string | undefined {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

/** Every value of a response header (`set-cookie` arrives as several). */
export function headerValues(headers: ResponseHeaders, name: string): string[] {
  const value = headers[name];
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

/**
 * Reads a body into memory, refusing past `maxBytes`. A declared
 * `Content-Length` over the cap is refused before a byte is read; a chunked
 * body is cut off the moment it crosses the cap, so an upstream that starts
 * streaming a video instead of a page cannot exhaust the worker's memory.
 */
export async function readBodyCapped(
  body: ResponseBody,
  headers: ResponseHeaders,
  maxBytes: number,
): Promise<Buffer> {
  const declared = Number(headerValue(headers, 'content-length') ?? Number.NaN);
  if (Number.isFinite(declared) && declared > maxBytes) {
    body.destroy();
    throw new BodyTooLargeError(maxBytes);
  }
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    body.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        body.destroy(new BodyTooLargeError(maxBytes));
        return;
      }
      chunks.push(chunk);
    });
    body.once('error', reject);
    body.once('end', () => {
      resolve(Buffer.concat(chunks));
    });
  });
}

/**
 * Decodes bytes with the charset the response declares, falling back to UTF-8
 * for a missing or unknown label (every upstream here serves UTF-8 today).
 */
export function decodeBody(bytes: Buffer, contentType: string | undefined): string {
  const label = /charset\s*=\s*["']?([^;"'\s]+)/iu.exec(contentType ?? '')?.[1];
  if (label !== undefined) {
    try {
      return new TextDecoder(label).decode(bytes);
    } catch (unknownLabel) {
      if (!(unknownLabel instanceof RangeError)) {
        throw unknownLabel;
      }
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

/** Drains a body we will not read, so its connection returns to the pool. */
export async function discardBody(body: ResponseBody): Promise<void> {
  await body.dump();
}

const DISPOSITION_FILENAME = /filename\*?\s*=\s*(?:UTF-8'')?"?([^";]+)"?/iu;

/** The file name a `Content-Disposition` header names, decoded when it is percent-encoded. */
export function dispositionFilename(header: string): string | null {
  const raw = DISPOSITION_FILENAME.exec(header)?.[1]?.trim();
  if (raw === undefined || raw === '') {
    return null;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    // A stray `%` is part of the name, not an escape.
    return raw;
  }
}
