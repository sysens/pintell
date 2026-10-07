import type { AiFailureReason } from '@pintell/ai';
import type { ErrorCode } from '@pintell/contracts';

/** A failed model call as the contract's stream error: transient trouble is retryable. */
export function failureCode(reason: AiFailureReason): ErrorCode {
  switch (reason) {
    case 'rate_limited':
    case 'overloaded':
    case 'timeout':
    case 'connection':
    case 'server_error':
    case 'api_error':
    case 'payment_required': // no balance on the provider account: an outage until topped up
      return 'service_unavailable';
    case 'not_configured':
    case 'authentication':
    case 'permission_denied':
      return 'feature_disabled';
    case 'refused':
    case 'max_tokens':
    case 'context_window_exceeded':
    case 'paused':
    case 'empty_response':
    case 'invalid_json':
    case 'invalid_output':
    case 'bad_request':
    case 'not_found':
    case 'aborted':
      return 'internal_error';
  }
}
