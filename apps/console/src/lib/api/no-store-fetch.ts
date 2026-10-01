/**
 * Operator data is never cached — not by Next's data cache on the server, not by the
 * browser's HTTP cache — so every call goes through this wrapper.
 */
export function noStoreFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, cache: 'no-store' });
}
