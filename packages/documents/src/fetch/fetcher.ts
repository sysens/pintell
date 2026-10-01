import { ensureError } from '@pintell/contracts';
import { type Dispatcher, request } from 'undici';

import { classifyFailure, onRedirect, unreachable } from './failures.js';
import type { FetchOutcome } from './outcome.js';
import { type ConnectionLimits, createPinnedDispatcher } from './pinned-agent.js';
import {
  callerHeaders,
  type HeaderSource,
  headerValue,
  OriginCookieJar,
} from './request-headers.js';
import { readResponse } from './response.js';
import { checkUrl, type Resolver, systemResolver, type VettedTarget, vetUrl } from './target.js';
import { toDirectUrl } from './url.js';

/**
 * Legacy `HARVEST_MAX_BYTES`: bidding documents run to tens of megabytes;
 * anything past this is a video or a mis-linked archive.
 */
export const DEFAULT_MAX_BYTES = 60 * 1024 * 1024;
export const DEFAULT_MAX_REDIRECTS = 5;

/** A dispatcher for one vetted hop, and how to dispose of it afterwards. */
export interface DispatcherLease {
  readonly dispatcher: Dispatcher;
  release(): Promise<void>;
}

export interface DocumentFetcherOptions {
  readonly userAgent: string;
  readonly resolver?: Resolver;
  readonly maxBytes?: number;
  readonly maxRedirects?: number;
  /** Whole fetch, every hop and the body included. */
  readonly totalTimeoutMs?: number;
  readonly headersTimeoutMs?: number;
  /** Longest silence between two body chunks. */
  readonly bodyTimeoutMs?: number;
  readonly connectTimeoutMs?: number;
  /** Test seam. Production pins each hop with `createPinnedDispatcher`. */
  readonly connect?: (target: VettedTarget, limits: ConnectionLimits) => DispatcherLease;
}

export interface FetchInit {
  /** Aborting it makes `fetch` throw: a cancelled job has no outcome to record. */
  readonly signal?: AbortSignal;
  /** Extra request headers. Credentials among them are sent to the first origin only. */
  readonly headers?: HeaderSource;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

type HopResult =
  | { readonly kind: 'redirect'; readonly next: URL }
  | { readonly kind: 'final'; readonly outcome: FetchOutcome };

interface HopContext {
  readonly signal: AbortSignal;
  readonly cookies: OriginCookieJar;
  readonly headers: Record<string, string>;
  readonly hop: number;
}

function defaultConnect(target: VettedTarget, limits: ConnectionLimits): DispatcherLease {
  const agent = createPinnedDispatcher(target, limits);
  return { dispatcher: agent, release: () => agent.destroy() };
}

/**
 * The one way this system requests a URL that someone else chose (R7).
 *
 * Every hop — the first and each redirect — is checked for scheme, port and
 * credentials, resolved, checked against private and reserved ranges, and
 * connected to the exact address that passed. Redirects are followed by hand
 * because an automatic follower (the legacy `requests` default) connects
 * before anyone gets to look at the next address.
 */
export class DocumentFetcher {
  readonly #userAgent: string;
  readonly #resolver: Resolver;
  readonly #maxRedirects: number;
  readonly #totalTimeoutMs: number;
  readonly #limits: ConnectionLimits;
  readonly #connect: (target: VettedTarget, limits: ConnectionLimits) => DispatcherLease;

  constructor(options: DocumentFetcherOptions) {
    this.#userAgent = options.userAgent;
    this.#resolver = options.resolver ?? systemResolver;
    this.#maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
    this.#totalTimeoutMs = options.totalTimeoutMs ?? 180_000;
    this.#limits = {
      maxBytes: options.maxBytes ?? DEFAULT_MAX_BYTES,
      connectTimeoutMs: options.connectTimeoutMs ?? 10_000,
      headersTimeoutMs: options.headersTimeoutMs ?? 30_000,
      bodyTimeoutMs: options.bodyTimeoutMs ?? 60_000,
    };
    this.#connect = options.connect ?? defaultConnect;
  }

  /**
   * Fetches a document. Never throws for anything the remote side does; throws
   * only when `init.signal` is aborted.
   *
   * Google share links are rewritten to their download form first.
   */
  async fetch(rawUrl: string, init: FetchInit = {}): Promise<FetchOutcome> {
    const first = checkUrl(toDirectUrl(rawUrl));
    if (!first.ok) {
      return first.outcome;
    }
    const deadline = AbortSignal.timeout(this.#totalTimeoutMs);
    const signal = init.signal === undefined ? deadline : AbortSignal.any([init.signal, deadline]);
    const cookies = new OriginCookieJar();

    let url = first.url;
    for (let hop = 0; hop <= this.#maxRedirects; hop += 1) {
      const headers = callerHeaders(init.headers, url.origin === first.url.origin);
      let result: HopResult;
      try {
        result = await this.#hop(url, { signal, cookies, headers, hop });
      } catch (error) {
        init.signal?.throwIfAborted();
        if (deadline.aborted) {
          return unreachable('timeout', `no complete response within ${this.#totalTimeoutMs} ms`);
        }
        return classifyFailure(ensureError(error), this.#limits.maxBytes);
      }
      if (result.kind === 'final') {
        return result.outcome;
      }
      url = result.next;
    }
    return {
      kind: 'rejected',
      reason: 'too_many_redirects',
      detail: `more than ${this.#maxRedirects} redirects`,
    };
  }

  async #hop(url: URL, context: HopContext): Promise<HopResult> {
    const vetted = await vetUrl(url, this.#resolver);
    if (!vetted.ok) {
      const outcome = context.hop === 0 ? vetted.outcome : onRedirect(url, vetted.outcome);
      return { kind: 'final', outcome };
    }
    const lease = this.#connect(vetted.target, this.#limits);
    try {
      const response = await request(url, {
        dispatcher: lease.dispatcher,
        method: 'GET',
        headers: this.#requestHeaders(url, context),
        signal: context.signal,
        headersTimeout: this.#limits.headersTimeoutMs,
        bodyTimeout: this.#limits.bodyTimeoutMs,
      });
      context.cookies.store(url, response.headers['set-cookie']);

      if (!REDIRECT_STATUSES.has(response.statusCode)) {
        return { kind: 'final', outcome: await readResponse(url, response, this.#limits.maxBytes) };
      }
      await response.body.dump();
      const location = headerValue(response.headers.location);
      if (location === null) {
        const status = response.statusCode;
        const outcome = unreachable(
          'redirect_without_location',
          'redirect without Location',
          status,
        );
        return { kind: 'final', outcome };
      }
      const next = checkUrl(URL.parse(location, url.href) ?? '');
      return next.ok
        ? { kind: 'redirect', next: next.url }
        : { kind: 'final', outcome: onRedirect(location, next.outcome) };
    } finally {
      await lease.release();
    }
  }

  #requestHeaders(url: URL, context: HopContext): Record<string, string> {
    const headers: Record<string, string> = {
      // Deliberately broad: borrowers serve documents under many content
      // types, and a narrow Accept earns a 406 from some CMSs.
      accept: '*/*',
      ...context.headers,
      'user-agent': this.#userAgent,
      // The bytes are hashed and stored as served; no transparent decoding.
      'accept-encoding': 'identity',
    };
    const jarCookies = context.cookies.header(url);
    if (jarCookies !== null) {
      headers.cookie =
        headers.cookie === undefined ? jarCookies : `${headers.cookie}; ${jarCookies}`;
    }
    return headers;
  }
}
