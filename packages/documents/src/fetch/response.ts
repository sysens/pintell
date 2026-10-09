import type { Dispatcher } from 'undici';

import { sha256Hex } from '../internal/hash.js';
import { readCapped } from './body.js';
import { tooLarge, unreachable } from './failures.js';
import type { FetchOutcome } from './outcome.js';
import { headerValue } from './request-headers.js';
import { isAccessWall, sniffFormat } from './sniff.js';

/**
 * Turns the final (non-redirect) response of a fetch into an outcome.
 *
 * 401/403 are access walls like the sign-in pages Drive answers with 200 —
 * both are retried later, because borrowers open folders after publishing.
 * The declared length is checked before reading, and the body is read with a
 * hard cap regardless, since the declaration may be absent or false.
 */
export async function readResponse(
  url: URL,
  response: Dispatcher.ResponseData,
  maxBytes: number,
): Promise<FetchOutcome> {
  const status = response.statusCode;
  if (status === 401 || status === 403) {
    await response.body.dump();
    return { kind: 'access_denied', finalUrl: url.href, status, detail: `HTTP ${status}` };
  }
  if (status < 200 || status >= 300) {
    await response.body.dump();
    return unreachable('http_error', `HTTP ${status}`, status);
  }

  const declared = Number(headerValue(response.headers['content-length']) ?? Number.NaN);
  if (Number.isFinite(declared) && declared > maxBytes) {
    response.body.destroy();
    return tooLarge(`declares ${declared} bytes, cap is ${maxBytes}`);
  }
  const body = await readCapped(
    response.body,
    maxBytes,
    Number.isFinite(declared) ? declared : undefined,
  );
  if (body.kind === 'too_large') {
    return tooLarge(`exceeds size cap (${maxBytes} bytes)`);
  }
  if (body.bytes.length === 0) {
    return unreachable('empty_body', 'empty body', status);
  }

  const contentType = headerValue(response.headers['content-type']);
  const format = sniffFormat(body.bytes, contentType);
  if (format === 'html' && isAccessWall(body.bytes)) {
    return {
      kind: 'access_denied',
      finalUrl: url.href,
      status,
      detail: 'response is an access wall, not a document',
    };
  }
  return {
    kind: 'ok',
    bytes: body.bytes,
    contentType,
    finalUrl: url.href,
    status,
    sha256: sha256Hex(body.bytes),
    format,
  };
}
