/**
 * gRPC status codes that mean "Permify could not answer right now", as opposed
 * to "Permify refused this request" (a bug on our side: unknown permission,
 * schema mismatch, bad tenant).
 */
const TRANSIENT_CODES = new Set([
  1, // CANCELLED
  2, // UNKNOWN
  4, // DEADLINE_EXCEEDED
  8, // RESOURCE_EXHAUSTED
  13, // INTERNAL
  14, // UNAVAILABLE
]);
const TIMEOUT_CODES = new Set([1, 4]);

export type AuthzFailure = 'timeout' | 'unavailable' | 'rejected';

/**
 * Any failure to get an authorization answer. Callers fail closed: the API
 * maps it to `service_unavailable` and never treats it as "allowed".
 * `failure` tells an outage (`timeout`, `unavailable`: retry later) from a
 * request Permify rejected (`rejected`: fix the caller or the schema).
 */
export class AuthzUnavailableError extends Error {
  override readonly name = 'AuthzUnavailableError';

  constructor(
    readonly operation: string,
    readonly failure: AuthzFailure,
    readonly grpcCode: number | null,
    options: { cause: Error },
  ) {
    super(`Permify ${operation} failed (${failure}): ${options.cause.message}`, options);
  }
}

function grpcCodeOf(error: Error): number | null {
  return 'code' in error && typeof error.code === 'number' ? error.code : null;
}

/** Classifies a transport error (nice-grpc `ClientError`, abort, socket error). */
export function toAuthzError(operation: string, error: Error): AuthzUnavailableError {
  if (error instanceof AuthzUnavailableError) {
    return error;
  }
  const code = grpcCodeOf(error);
  let failure: AuthzFailure;
  if (
    error.name === 'AbortError' ||
    error.name === 'TimeoutError' ||
    (code !== null && TIMEOUT_CODES.has(code))
  ) {
    failure = 'timeout';
  } else if (code === null || TRANSIENT_CODES.has(code)) {
    failure = 'unavailable';
  } else {
    failure = 'rejected';
  }
  return new AuthzUnavailableError(operation, failure, code, { cause: error });
}
