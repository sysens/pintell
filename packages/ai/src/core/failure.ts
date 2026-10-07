/**
 * Why a model call produced no usable answer. Every public entry point in this
 * package reports these as data (`{ ok: false, reason }`) instead of throwing:
 * a worker job or an SSE stream must be able to record the outcome and move on,
 * and a caller that forgets a `try` must not turn a rate limit into a crash.
 */
export const AI_FAILURE_REASONS = [
  /** No credential or provider configured for this feature. */
  'not_configured',
  /** The model or its safety classifiers declined (`stop_reason: refusal`). */
  'refused',
  /** Output hit `max_tokens`; structured output is incomplete and unusable. */
  'max_tokens',
  'context_window_exceeded',
  /** A server-tool turn paused more times than the caller allows. */
  'paused',
  /** The response carried no text block at all. */
  'empty_response',
  /** The text was not JSON. */
  'invalid_json',
  /** The JSON did not match the expected schema. */
  'invalid_output',
  'rate_limited',
  'overloaded',
  'timeout',
  'connection',
  'authentication',
  'permission_denied',
  /** HTTP 402: the provider or gateway account has no balance left. */
  'payment_required',
  'bad_request',
  'not_found',
  'server_error',
  'aborted',
  'api_error',
] as const;
export type AiFailureReason = (typeof AI_FAILURE_REASONS)[number];

/** Reasons worth retrying later with the same input (the job queue decides when). */
export const TRANSIENT_FAILURE_REASONS: ReadonlySet<AiFailureReason> = new Set<AiFailureReason>([
  'rate_limited',
  'overloaded',
  'timeout',
  'connection',
  'server_error',
]);

export interface AiFailure {
  reason: AiFailureReason;
  /** Diagnostic text for logs and the console. Never shown to vendors verbatim. */
  message: string;
}

export function isTransientFailure(reason: AiFailureReason): boolean {
  return TRANSIENT_FAILURE_REASONS.has(reason);
}
