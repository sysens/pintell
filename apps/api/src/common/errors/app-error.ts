import type { ErrorCode, FieldError } from '@pintell/contracts';

import { ERROR_MESSAGES } from './error-messages.js';

export interface AppErrorExtras {
  /** Sent as `Retry-After` and `retryAfterSeconds` (throttling, quota, maintenance). */
  readonly retryAfterSeconds?: number;
  readonly fields?: readonly FieldError[];
  /** Kept for logs and Sentry; never serialised into the response. */
  readonly cause?: Error;
}

/**
 * An expected failure with a stable code. Feature code throws it for every outcome
 * a client must react to (`throw new AppError('not_found', 404)`); the global filter
 * turns it into the contracts error envelope.
 *
 * `message` must be safe to show a user. When omitted, the English fallback for the
 * code is used.
 */
export class AppError extends Error {
  override readonly name = 'AppError';
  readonly retryAfterSeconds: number | undefined;
  readonly fields: readonly FieldError[] | undefined;

  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message?: string,
    extras: AppErrorExtras = {},
  ) {
    super(
      message ?? ERROR_MESSAGES[code],
      extras.cause === undefined ? undefined : { cause: extras.cause },
    );
    if (!Number.isInteger(status) || status < 400 || status > 599) {
      throw new RangeError(`AppError status must be an HTTP error status, got ${status}`);
    }
    if (
      extras.retryAfterSeconds !== undefined &&
      (!Number.isInteger(extras.retryAfterSeconds) || extras.retryAfterSeconds < 0)
    ) {
      throw new RangeError('retryAfterSeconds must be a non-negative integer');
    }
    this.retryAfterSeconds = extras.retryAfterSeconds;
    this.fields = extras.fields;
  }
}

export function notFound(message?: string): AppError {
  return new AppError('not_found', 404, message);
}

/** A dependency (Clerk, Redis, a queue) failed; the cause is logged, never sent. */
export function serviceUnavailable(cause: Error, retryAfterSeconds = 5): AppError {
  return new AppError('service_unavailable', 503, undefined, { cause, retryAfterSeconds });
}
