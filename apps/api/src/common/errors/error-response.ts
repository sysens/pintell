import { HttpException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { AuthzUnavailableError } from '@pintell/authz';
import type { ApiErrorBody, ErrorCode, FieldError } from '@pintell/contracts';

import { AppError } from './app-error.js';
import { ERROR_MESSAGES } from './error-messages.js';
import { RequestValidationError } from './request-validation.js';

/** How long a client should wait before retrying after an authorization outage. */
const AUTHZ_RETRY_AFTER_SECONDS = 5;
/** …and after its query was stopped by the statement timeout. */
const QUERY_RETRY_AFTER_SECONDS = 5;

/** What the filter sends and how loudly it reports the failure. */
export interface ErrorResponse {
  readonly status: number;
  readonly body: ApiErrorBody;
  /**
   * `unexpected`: a bug or unknown failure (error log + Sentry);
   * `degraded`: a dependency outage (warn log, no Sentry noise);
   * `expected`: a normal client-facing refusal (no log beyond the access log).
   */
  readonly severity: 'unexpected' | 'degraded' | 'expected';
}

const CODE_BY_STATUS: Readonly<Partial<Record<number, ErrorCode>>> = {
  400: 'invalid',
  401: 'not_authenticated',
  403: 'permission_denied',
  404: 'not_found',
  405: 'method_not_allowed',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'throttled',
  503: 'service_unavailable',
};

export function codeForStatus(status: number): ErrorCode {
  return CODE_BY_STATUS[status] ?? (status >= 500 ? 'internal_error' : 'invalid');
}

interface Envelope {
  readonly code: ErrorCode;
  readonly status: number;
  readonly message?: string;
  readonly retryAfterSeconds?: number | undefined;
  readonly fields?: readonly FieldError[] | undefined;
}

function envelope(input: Envelope, requestId: string | undefined): ApiErrorBody {
  return {
    error: {
      code: input.code,
      message: input.message ?? ERROR_MESSAGES[input.code],
      status: input.status,
      ...(requestId === undefined ? {} : { requestId }),
      ...(input.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: input.retryAfterSeconds }),
      ...(input.fields === undefined ? {} : { fields: [...input.fields] }),
    },
  };
}

function severityOf(status: number, code: ErrorCode): ErrorResponse['severity'] {
  if (status < 500) {
    return 'expected';
  }
  return code === 'internal_error' ? 'unexpected' : 'degraded';
}

/**
 * Fastify raises plain errors with `statusCode` for transport problems: malformed
 * JSON (4xx), and a handler past its timeout (`FST_ERR_HANDLER_TIMEOUT`, 503) —
 * an overloaded dependency, not a bug. Fastify's own 500s stay internal errors.
 */
function transportStatus(error: Error): number | null {
  if ('statusCode' in error && typeof error.statusCode === 'number') {
    const status = error.statusCode;
    if (status >= 400 && status < 500) {
      return status;
    }
    const fastifyError =
      'code' in error && typeof error.code === 'string' && error.code.startsWith('FST_ERR_');
    return status === 503 && fastifyError ? status : null;
  }
  return null;
}

/** Postgres `query_canceled`: the session's statement timeout (or an operator) stopped it. */
const QUERY_CANCELED = '57014';
const MAX_CAUSE_DEPTH = 5;

/** A query stopped by `DATABASE_STATEMENT_TIMEOUT_MS`, anywhere in the cause chain (Drizzle wraps it). */
function isCanceledQuery(error: Error): boolean {
  let current: Error | undefined = error;
  for (let depth = 0; current !== undefined && depth < MAX_CAUSE_DEPTH; depth += 1) {
    if ('code' in current && current.code === QUERY_CANCELED) {
      return true;
    }
    current = current.cause instanceof Error ? current.cause : undefined;
  }
  return false;
}

/**
 * Maps any thrown value to the contracts envelope. Only `AppError` messages reach
 * the client verbatim (they are written to be shown); every other failure gets the
 * fallback text for its code, so internals never leak.
 */
export function toErrorResponse(error: Error, requestId: string | undefined): ErrorResponse {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: envelope(
        {
          code: error.code,
          status: error.status,
          message: error.message,
          retryAfterSeconds: error.retryAfterSeconds,
          fields: error.fields,
        },
        requestId,
      ),
      severity: severityOf(error.status, error.code),
    };
  }
  if (error instanceof RequestValidationError) {
    return {
      status: 400,
      body: envelope({ code: 'invalid', status: 400, fields: error.fields }, requestId),
      severity: 'expected',
    };
  }
  if (error instanceof AuthzUnavailableError) {
    return {
      status: 503,
      body: envelope(
        {
          code: 'service_unavailable',
          status: 503,
          retryAfterSeconds: AUTHZ_RETRY_AFTER_SECONDS,
        },
        requestId,
      ),
      // A rejected request is our bug (unknown permission, schema drift), not an outage.
      severity: error.failure === 'rejected' ? 'unexpected' : 'degraded',
    };
  }
  if (error instanceof ThrottlerException) {
    return {
      status: 429,
      body: envelope({ code: 'throttled', status: 429 }, requestId),
      severity: 'expected',
    };
  }
  if (error instanceof HttpException) {
    const status = error.getStatus();
    const code = codeForStatus(status);
    return {
      status,
      body: envelope({ code, status }, requestId),
      severity: severityOf(status, code),
    };
  }
  const status = transportStatus(error);
  if (status !== null) {
    const code = error instanceof SyntaxError ? 'parse_error' : codeForStatus(status);
    return {
      status,
      body: envelope({ code, status }, requestId),
      severity: severityOf(status, code),
    };
  }
  if (isCanceledQuery(error)) {
    // Too slow under the current load: the client may retry; logged, not a Sentry issue.
    return {
      status: 503,
      body: envelope(
        { code: 'service_unavailable', status: 503, retryAfterSeconds: QUERY_RETRY_AFTER_SECONDS },
        requestId,
      ),
      severity: 'degraded',
    };
  }
  return {
    status: 500,
    body: envelope({ code: 'internal_error', status: 500 }, requestId),
    severity: 'unexpected',
  };
}
