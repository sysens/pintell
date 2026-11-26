import type { Dispatcher } from 'undici';

import type { Upstream } from '../errors.js';
import type { CookieJar } from './cookie-jar.js';
import type { HttpMethod, RetryPolicy } from './retry-policy.js';
import type { Clock, Sleep } from './timing.js';

/**
 * What a source client takes from its host besides configuration. Injected so
 * tests run against undici's `MockAgent` and never really sleep.
 */
export interface TransportOptions {
  readonly dispatcher?: Dispatcher;
  readonly sleep?: Sleep;
  readonly clock?: Clock;
}

export interface HttpClientOptions {
  readonly upstream: Upstream;
  readonly userAgent: string;
  /** Budget for one attempt, redirects and body included. */
  readonly timeoutMs: number;
  readonly retry: RetryPolicy;
  readonly maxResponseBytes: number;
  /** Sent with every request (e.g. `Accept`). */
  readonly headers?: Readonly<Record<string, string>>;
  /** Tests pass a `MockAgent`; production uses undici's global agent. */
  readonly dispatcher?: Dispatcher;
  readonly cookieJar?: CookieJar;
  /** Minimum quiet time between two requests of this client. */
  readonly requestGapMs?: number;
  readonly maxRedirects?: number;
  readonly sameOriginRedirects?: boolean;
  /** Keep broken first-party HTTP redirects on HTTPS; never send a request in the clear. */
  readonly upgradeInsecureRedirects?: boolean;
  readonly sleep?: Sleep;
  readonly clock?: Clock;
}

export interface HttpRequest {
  readonly method: HttpMethod;
  readonly url: string;
  /** Form fields for a POST, sent `application/x-www-form-urlencoded`, in this order. */
  readonly form?: readonly (readonly [string, string])[];
  readonly headers?: Readonly<Record<string, string>>;
  /** Non-2xx statuses that are an answer, not a failure (a staff page's 404). */
  readonly acceptStatus?: readonly number[];
  /** A larger cap for this request than the client's own (a file rather than a page). */
  readonly maxResponseBytes?: number;
  /** A longer budget per attempt than the client's own: a file is read whole under one timeout. */
  readonly timeoutMs?: number;
  /**
   * How long the answer may stay silent (no headers yet, or no further byte of
   * the body) before the attempt is given up as a timeout. Without it only the
   * budget above ends an attempt. For a large file from a slow server: the
   * budget can then be generous, since a transfer that stops is caught here.
   */
  readonly idleTimeoutMs?: number;
  readonly signal?: AbortSignal;
}

export interface HttpResponse {
  /** The URL that finally answered, after redirects. */
  readonly url: string;
  readonly status: number;
  readonly contentType: string;
  /** Validator for a conditional revalidation; absent when the upstream gave none. */
  readonly etag?: string;
  /** Original modification timestamp, retained for observability. */
  readonly lastModified?: string;
  readonly text: string;
}

/** A response kept as bytes: a file, never decoded as text. */
export interface HttpDownload {
  readonly url: string;
  readonly status: number;
  readonly contentType: string;
  /** The file name from `Content-Disposition`, when the server gave one. */
  readonly filename: string | null;
  readonly bytes: Uint8Array;
}
