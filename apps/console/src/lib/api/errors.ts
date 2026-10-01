import { isApiRequestError } from '@pintell/api-client';
import type { ErrorCode } from '@pintell/contracts';

/** What the UI needs to explain a failed call: the translated code and a reference. */
export interface ErrorDescription {
  code: ErrorCode | null;
  requestId: string | null;
}

export function describeError(error: Error): ErrorDescription {
  if (isApiRequestError(error)) {
    return { code: error.code, requestId: error.requestId };
  }
  return { code: null, requestId: null };
}

/** 4xx failures are answers, not accidents: retrying them only repeats the refusal. */
export function isClientError(error: Error): boolean {
  return isApiRequestError(error) && error.status >= 400 && error.status < 500;
}
