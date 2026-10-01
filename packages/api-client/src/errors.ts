import {
  apiErrorSchema,
  ensureError,
  type ApiErrorBody,
  type ErrorCode,
  type FieldError,
} from '@pintell/contracts';
import { z } from 'zod';

export interface ApiRequestErrorInit {
  code: ErrorCode;
  /** HTTP status; 0 when no response was received. */
  status: number;
  message: string;
  requestId?: string | null;
  fields?: readonly FieldError[];
  retryAfterSeconds?: number | null;
  cause?: Error;
}

/**
 * Every failure a client call can end in, except cancellation (an aborted
 * call rejects with the signal's own reason, as `fetch` does). UI code
 * translates `code`; `message` is an English fallback for logs.
 */
export class ApiRequestError extends Error {
  override readonly name = 'ApiRequestError';
  readonly code: ErrorCode;
  readonly status: number;
  readonly requestId: string | null;
  readonly fields: readonly FieldError[];
  readonly retryAfterSeconds: number | null;

  constructor(init: ApiRequestErrorInit) {
    super(init.message, init.cause === undefined ? undefined : { cause: init.cause });
    this.code = init.code;
    this.status = init.status;
    this.requestId = init.requestId ?? null;
    this.fields = init.fields ?? [];
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
  }
}

export function isApiRequestError(error: Error): error is ApiRequestError {
  return error instanceof ApiRequestError;
}

const STATUS_CODES: Readonly<Partial<Record<number, ErrorCode>>> = {
  400: 'invalid',
  401: 'not_authenticated',
  403: 'permission_denied',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'throttled',
  502: 'service_unavailable',
  503: 'service_unavailable',
  504: 'service_unavailable',
};

/** The code for a failure whose body is not our envelope (a proxy page, an empty 502). */
export function errorCodeForStatus(status: number): ErrorCode {
  return STATUS_CODES[status] ?? (status >= 500 ? 'internal_error' : 'invalid');
}

/** `Retry-After` as seconds: either delta-seconds or an HTTP date. */
export function parseRetryAfter(header: string | null, now: number): number | null {
  if (header === null) {
    return null;
  }
  const value = header.trim();
  if (/^\d+$/.test(value)) {
    return Number(value);
  }
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - now) / 1000));
}

function parseEnvelope(text: string): ApiErrorBody | null {
  if (text.trim() === '') {
    return null;
  }
  try {
    const parsed = apiErrorSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch (error) {
    const failure = ensureError(error);
    // Not JSON (an HTML page from a proxy): the caller degrades to the status code.
    if (failure instanceof SyntaxError) {
      return null;
    }
    throw failure;
  }
}

/** Maps a non-2xx response to an ApiRequestError, preferring the API's own envelope. */
export async function errorFromResponse(response: Response): Promise<ApiRequestError> {
  const headerRequestId = response.headers.get('x-request-id');
  const retryAfter = parseRetryAfter(response.headers.get('retry-after'), Date.now());
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    return new ApiRequestError({
      code: errorCodeForStatus(response.status),
      status: response.status,
      message: `HTTP ${String(response.status)}; the error body could not be read`,
      requestId: headerRequestId,
      retryAfterSeconds: retryAfter,
      cause: ensureError(error),
    });
  }
  const envelope = parseEnvelope(text);
  if (envelope !== null) {
    const { error } = envelope;
    return new ApiRequestError({
      code: error.code,
      status: response.status,
      message: error.message,
      requestId: error.requestId ?? headerRequestId,
      fields: error.fields ?? [],
      retryAfterSeconds: error.retryAfterSeconds ?? retryAfter,
    });
  }
  const statusText = response.statusText === '' ? '' : ` ${response.statusText}`;
  return new ApiRequestError({
    code: errorCodeForStatus(response.status),
    status: response.status,
    message: `HTTP ${String(response.status)}${statusText}`,
    requestId: headerRequestId,
    retryAfterSeconds: retryAfter,
  });
}

export interface ResponseContext {
  status: number;
  requestId: string | null;
}

/**
 * A 2xx body that does not match the contract: a server bug. Validation
 * issues are carried in `fields` so the failing paths reach the error report.
 */
export function contractViolation(
  message: string,
  context: ResponseContext,
  cause: Error,
): ApiRequestError {
  const fields =
    cause instanceof z.ZodError
      ? cause.issues.map((issue) => ({ path: issue.path.map(String).join('.'), code: issue.code }))
      : [];
  return new ApiRequestError({
    code: 'internal_error',
    status: context.status,
    message,
    requestId: context.requestId,
    fields,
    cause,
  });
}

/** True for the rejection an aborted signal produces (including `AbortSignal.timeout`). */
export function isAbort(error: Error, signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true || error.name === 'AbortError' || error.name === 'TimeoutError';
}

/** A request that never produced a response. Aborts pass through unchanged. */
export function networkFailure(error: Error, signal: AbortSignal | undefined): Error {
  if (isAbort(error, signal)) {
    return error;
  }
  return new ApiRequestError({
    code: 'service_unavailable',
    status: 0,
    message: 'The API could not be reached',
    cause: error,
  });
}
