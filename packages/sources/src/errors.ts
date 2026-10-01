/**
 * Every upstream this package talks to. Finer than `NoticeSource` because the
 * World Bank alone is three services with different limits and failure modes.
 */
export const UPSTREAMS = [
  'worldbank-notices',
  'worldbank-projects',
  'worldbank-documents',
  'worldbank-staff',
  /** worldbank.org itself, read for the Bank's logo. */
  'worldbank-site',
  'adb',
  'ebrd',
  'aiib',
] as const;
export type Upstream = (typeof UPSTREAMS)[number];

/** Base class of every failure raised while talking to or reading an upstream. */
export abstract class UpstreamError extends Error {
  abstract readonly kind: 'http' | 'transport' | 'parse';
  readonly upstream: Upstream;
  readonly url: string | null;

  protected constructor(upstream: Upstream, url: string | null, message: string, cause?: Error) {
    super(message, cause === undefined ? undefined : { cause });
    this.upstream = upstream;
    this.url = url;
  }
}

/** The upstream answered, with a status we cannot use (after the retry policy ran out). */
export class UpstreamHttpError extends UpstreamError {
  override readonly kind = 'http';
  readonly status: number;

  constructor(upstream: Upstream, url: string, status: number, detail?: string) {
    super(
      upstream,
      url,
      `${upstream}: ${url} answered ${status}${detail === undefined ? '' : ` (${detail})`}`,
    );
    this.name = 'UpstreamHttpError';
    this.status = status;
  }
}

export const TRANSPORT_FAILURES = ['timeout', 'network', 'too_large', 'aborted'] as const;
export type TransportFailure = (typeof TRANSPORT_FAILURES)[number];

/**
 * No usable answer arrived: the connection failed, the timeout fired, the body
 * exceeded the size cap, or the caller aborted. `aborted` is never retried.
 */
export class UpstreamTransportError extends UpstreamError {
  override readonly kind = 'transport';
  readonly reason: TransportFailure;

  constructor(upstream: Upstream, url: string, reason: TransportFailure, cause?: Error) {
    const suffix = cause === undefined ? '' : `: ${cause.message}`;
    super(upstream, url, `${upstream}: ${url} failed (${reason})${suffix}`, cause);
    this.name = 'UpstreamTransportError';
    this.reason = reason;
  }
}

/**
 * The upstream answered 2xx, but not with something we understand: invalid JSON,
 * a payload that fails its schema, or an HTML page that is not the page asked
 * for (an expired ADB form state comes back as the search page with status 200).
 * `context` names what was being read, so a run's error list says where it broke.
 */
export class UpstreamParseError extends UpstreamError {
  override readonly kind = 'parse';
  readonly context: string;

  constructor(upstream: Upstream, context: string, message: string, url?: string, cause?: Error) {
    super(upstream, url ?? null, `${upstream}: ${context}: ${message}`, cause);
    this.name = 'UpstreamParseError';
    this.context = context;
  }
}

export type UpstreamFailure = UpstreamHttpError | UpstreamTransportError | UpstreamParseError;

/** Narrows a caught `Error` to the failures this package raises on purpose. */
export function isUpstreamFailure(error: Error): error is UpstreamFailure {
  return error instanceof UpstreamError;
}

/**
 * True when the caller cancelled the work. That ends a walk; it is not an
 * upstream failure to record and step over.
 */
export function isCallerAbort(error: Error): boolean {
  return error instanceof UpstreamTransportError && error.reason === 'aborted';
}

/**
 * The failure to record and step over, when `error` is one; anything else — a
 * programming error, or the caller's own abort — is rethrown, because neither
 * is an upstream result a run should absorb.
 */
export function expectUpstreamFailure(error: Error): UpstreamFailure {
  if (!isUpstreamFailure(error) || isCallerAbort(error)) {
    throw error;
  }
  return error;
}

/**
 * One upstream row that could not be mapped. Collected and reported with the
 * page it came from rather than thrown, so one malformed row never costs the
 * rest of its page.
 */
export interface RowIssue {
  /** The upstream id when it could be read, else a positional hint such as `row 7`. */
  readonly ref: string;
  readonly reason: string;
}
