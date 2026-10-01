import { errors } from 'undici';

import type { FetchOutcome, RejectedOutcome, UnreachableOutcome } from './outcome.js';

const CONNECT_ERROR_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  'ETIMEDOUT',
]);

export function unreachable(
  reason: UnreachableOutcome['reason'],
  detail: string,
  status?: number,
): UnreachableOutcome {
  return status === undefined
    ? { kind: 'unreachable', reason, detail }
    : { kind: 'unreachable', reason, detail, status };
}

export function tooLarge(detail: string): RejectedOutcome {
  return { kind: 'rejected', reason: 'too_large', detail };
}

function errorCode(error: Error): string {
  return 'code' in error && typeof error.code === 'string' ? error.code : '';
}

/** Maps a transport failure onto the outcome vocabulary. */
export function classifyFailure(error: Error, maxBytes: number): FetchOutcome {
  if (error instanceof errors.ResponseExceededMaxSizeError) {
    return tooLarge(`exceeds size cap (${maxBytes} bytes)`);
  }
  if (
    error instanceof errors.HeadersTimeoutError ||
    error instanceof errors.BodyTimeoutError ||
    error instanceof errors.ConnectTimeoutError
  ) {
    return unreachable('timeout', error.message);
  }
  const code = errorCode(error);
  if (CONNECT_ERROR_CODES.has(code)) {
    return unreachable('connect_failed', `${code}: ${error.message}`);
  }
  return unreachable('network_error', code === '' ? error.message : `${code}: ${error.message}`);
}

/** Names the redirect in a refusal, so the recorded reason points at the hop that failed. */
export function onRedirect(
  target: URL | string,
  outcome: RejectedOutcome | UnreachableOutcome,
): RejectedOutcome | UnreachableOutcome {
  const where = typeof target === 'string' ? target : target.href;
  return { ...outcome, detail: `redirect to ${where}: ${outcome.detail}` };
}
