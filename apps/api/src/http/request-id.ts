import { requestId } from '@pintell/server-kit';

export const REQUEST_ID_HEADER = 'x-request-id';

/** Any RFC 9562 UUID (versions 1–8), case-insensitive. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * The id a request is logged, traced and answered under. An inbound `x-request-id`
 * (set by the web app's server or another Pintell service) is kept so one user
 * action can be followed across services — but only when it is a well-formed UUID:
 * anything else is attacker-controlled text that would land in every log line.
 */
export function resolveRequestId(header: string | readonly string[] | undefined): string {
  const value = typeof header === 'string' ? header : header?.[0];
  if (value !== undefined && UUID.test(value)) {
    return value.toLowerCase();
  }
  return requestId();
}
