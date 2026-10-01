export const HTTP_METHODS = ['GET', 'POST'] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

/**
 * When and how a request is tried again. Each upstream gets its own policy,
 * because the right amount of persistence differs by an order of magnitude
 * between a CDN-fronted search API and a portal that bans the caller's IP.
 */
export interface RetryPolicy {
  /** Total attempts, the first included. `1` means never retry. */
  readonly attempts: number;
  /** Delay before retry n is `backoffBaseMs * 2^(n-1)`, capped at `maxBackoffMs`. */
  readonly backoffBaseMs: number;
  readonly maxBackoffMs: number;
  /** Statuses worth another attempt. Anything else is final at once. */
  readonly retryOnStatus: readonly number[];
  readonly retryMethods: readonly HttpMethod[];
  /** Whether a timeout or connection failure is retried (an abort never is). */
  readonly retryOnTransportFailure: boolean;
  /** Use the server's `Retry-After` (capped at `maxBackoffMs`) instead of the backoff. */
  readonly honourRetryAfter: boolean;
}

const TRANSIENT_STATUSES = [429, 500, 502, 503, 504] as const;

/**
 * World Bank search APIs (notices, projects, documents): three retries at
 * 1.5 s, 3 s and 6 s on 429 and 5xx, GET only. A public open-data service
 * behind a CDN absorbs that easily, and a 4xx other than 429 means the request
 * itself is wrong, so repeating it cannot help.
 */
export const WORLDBANK_RETRY_POLICY: RetryPolicy = {
  attempts: 4,
  backoffBaseMs: 1500,
  maxBackoffMs: 120_000,
  retryOnStatus: TRANSIENT_STATUSES,
  retryMethods: ['GET'],
  retryOnTransportFailure: true,
  honourRetryAfter: true,
};

/** The staff blog page is an enrichment nobody waits on: two quick retries, then move on. */
export const STAFF_PAGE_RETRY_POLICY: RetryPolicy = {
  attempts: 3,
  backoffBaseMs: 400,
  maxBackoffMs: 10_000,
  retryOnStatus: TRANSIENT_STATUSES,
  retryMethods: ['GET'],
  retryOnTransportFailure: true,
  honourRetryAfter: true,
};

/** A bank's own website, read once a week for its logo: nobody waits on it either. */
export const WEBSITE_RETRY_POLICY: RetryPolicy = STAFF_PAGE_RETRY_POLICY;

/**
 * ADB CMS. POST is retried too, unlike everywhere else: every CMS read is a
 * POST of the whole form, so excluding it would leave the walk with no retry at
 * all. Safe because none of these posts creates anything — they are navigation
 * events in a read-only guest session.
 */
export const ADB_RETRY_POLICY: RetryPolicy = {
  attempts: 4,
  backoffBaseMs: 1500,
  maxBackoffMs: 60_000,
  retryOnStatus: TRANSIENT_STATUSES,
  retryMethods: ['GET', 'POST'],
  retryOnTransportFailure: true,
  honourRetryAfter: true,
};

/**
 * EBRD ECEPP: fail fast, on purpose. The portal sits behind a rate limiter that
 * blocks the caller's IP on TCP 443 when it sees too many requests, and a
 * blocked SYN simply times out. The legacy default (three retries with growing
 * backoff, times ~30 detail pages, at a 40 s timeout each) turned one bad tick
 * into an hour of SYNs against the very limiter doing the blocking, which
 * extended the block. So: one retry after half a second, 5xx and transport
 * failures only. 429 is final — retrying into a rate limiter is how the ban
 * starts.
 */
export const EBRD_RETRY_POLICY: RetryPolicy = {
  attempts: 2,
  backoffBaseMs: 500,
  maxBackoffMs: 5_000,
  retryOnStatus: [500, 502, 503, 504],
  retryMethods: ['GET'],
  retryOnTransportFailure: true,
  honourRetryAfter: false,
};

/** Statuses whose `Retry-After` header is meaningful (RFC 9110). */
const RETRY_AFTER_STATUSES = new Set([413, 429, 503]);

/**
 * How long to wait before retry number `retry` (1-based).
 *
 * `retryAfter` is the raw header of the failed response, honoured when the
 * policy allows and the status carries one — capped, so a misbehaving server
 * cannot park the worker for an hour.
 */
export function retryDelayMs(
  policy: RetryPolicy,
  retry: number,
  failure: { readonly status: number | null; readonly retryAfter: string | undefined },
  now: Date,
): number {
  const exponential = policy.backoffBaseMs * 2 ** Math.max(retry - 1, 0);
  const backoff = Math.min(exponential, policy.maxBackoffMs);
  if (
    !policy.honourRetryAfter ||
    failure.status === null ||
    !RETRY_AFTER_STATUSES.has(failure.status) ||
    failure.retryAfter === undefined
  ) {
    return backoff;
  }
  const stated = parseRetryAfterMs(failure.retryAfter, now);
  return stated === null ? backoff : Math.min(stated, policy.maxBackoffMs);
}

/** `Retry-After` as milliseconds: delta-seconds or an HTTP date. Null when unreadable. */
export function parseRetryAfterMs(header: string, now: Date): number | null {
  const text = header.trim();
  if (/^\d+$/u.test(text)) {
    return Number(text) * 1000;
  }
  const at = Date.parse(text);
  if (Number.isNaN(at)) {
    return null;
  }
  return Math.max(at - now.getTime(), 0);
}

/** Whether a response status earns another attempt under `policy`. */
export function isRetryableStatus(
  policy: RetryPolicy,
  method: HttpMethod,
  status: number,
): boolean {
  return policy.retryMethods.includes(method) && policy.retryOnStatus.includes(status);
}
