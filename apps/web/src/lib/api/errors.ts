import { isApiRequestError, type ApiRequestError } from '@pintell/api-client';
import type { ErrorCode } from '@pintell/contracts';

/** A failure as the UI shows it: an `errors.code.*` message key plus what support needs. */
export interface ApiFailure {
  code: ErrorCode;
  status: number;
  requestId: string | null;
  retryAfterSeconds: number | null;
}

/** Codes that mean "sign in / finish onboarding" rather than "something broke". */
export const ACCESS_CODES = [
  'not_authenticated',
  'authentication_failed',
  'permission_denied',
  'organization_required',
  'organization_pending',
  'organization_rejected',
] as const satisfies readonly ErrorCode[];
export type AccessCode = (typeof ACCESS_CODES)[number];

export function isAccessCode(code: ErrorCode): code is AccessCode {
  return (ACCESS_CODES as readonly ErrorCode[]).includes(code);
}

/**
 * Describes any caught error. Anything that is not an `ApiRequestError` is a
 * bug in the calling code, reported as `internal_error` with no request id.
 */
export function describeApiError(error: Error): ApiFailure {
  if (isApiRequestError(error)) {
    return {
      code: error.code,
      status: error.status,
      requestId: error.requestId,
      retryAfterSeconds: error.retryAfterSeconds,
    };
  }
  return { code: 'internal_error', status: 0, requestId: null, retryAfterSeconds: null };
}

/** Transient failures worth retrying: no response, rate limit, gateway and server errors. */
export function isTransient(error: ApiRequestError): boolean {
  return (
    error.status === 0 ||
    error.status === 429 ||
    error.status >= 500 ||
    error.code === 'service_unavailable'
  );
}

export const MAX_QUERY_RETRIES = 2;

/**
 * TanStack Query retry policy: client errors (4xx) are final — retrying a 403
 * or a validation error cannot succeed and only delays the message.
 */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) {
    return false;
  }
  return isApiRequestError(error) && isTransient(error);
}

/** Backoff for retries, honouring the server's `Retry-After` when it gave one. */
export function retryDelayMs(attempt: number, error: Error): number {
  if (isApiRequestError(error) && error.retryAfterSeconds !== null) {
    return Math.min(error.retryAfterSeconds * 1000, 30_000);
  }
  return Math.min(1000 * 2 ** attempt, 8000);
}
