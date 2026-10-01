import type { DocumentFetcher, FetchOutcome } from '@pintell/documents/fetch';

/**
 * Whether anything answered at a URL. A slow or rude host is a real host, so
 * a timeout, an HTTP error status or a sign-in wall counts as live; what does
 * not is a name that never resolved, a refused connection, or an address the
 * SSRF policy would not let us reach (observed live: a plausible `.com` that
 * resolved in DNS and refused every connection).
 */
export function isLiveOutcome(outcome: FetchOutcome): boolean {
  switch (outcome.kind) {
    case 'ok':
    case 'access_denied':
      return true;
    case 'unreachable':
      return (
        outcome.reason === 'timeout' ||
        outcome.reason === 'http_error' ||
        outcome.reason === 'empty_body' ||
        outcome.reason === 'redirect_without_location'
      );
    case 'rejected':
      // A body past the probe's cap or a redirect loop is still a server answering.
      return outcome.reason === 'too_large' || outcome.reason === 'too_many_redirects';
  }
}

/**
 * `isLive` for the enrichment lookups, through the SSRF-safe fetcher: a URL a
 * model suggested is exactly the kind of address that must be vetted on every
 * hop. The fetcher only speaks GET; the probe instance caps the body at a few
 * hundred kilobytes and the bytes are dropped as soon as the answer is known.
 */
export function livenessProbe(
  fetcher: Pick<DocumentFetcher, 'fetch'>,
  signal: AbortSignal,
): (url: string) => Promise<boolean> {
  return async (url) => isLiveOutcome(await fetcher.fetch(url, { signal }));
}
