import { ensureError } from '@pintell/contracts';
import { request } from 'undici';

import {
  type Upstream,
  UpstreamError,
  UpstreamHttpError,
  UpstreamTransportError,
} from '../errors.js';
import type { HttpClientOptions, HttpDownload, HttpRequest, HttpResponse } from './http-types.js';
import {
  BodyTooLargeError,
  decodeBody,
  discardBody,
  dispositionFilename,
  headerValue,
  headerValues,
  readBodyCapped,
} from './response-body.js';
import { encodeForm, isSameHost, lowerCaseKeys, redirectDestination } from './request-parts.js';
import { isRetryableStatus, retryDelayMs } from './retry-policy.js';
import { type Clock, Pacer, type Sleep, realSleep, systemClock } from './timing.js';

interface RawResponse {
  readonly url: string;
  readonly status: number;
  readonly contentType: string;
  readonly contentDisposition: string;
  readonly etag: string | undefined;
  readonly lastModified: string | undefined;
  readonly body: Buffer;
}

interface AttemptResult {
  readonly response: RawResponse;
  readonly retryAfter: string | undefined;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * A small HTTP client over undici with the guarantees every adapter needs:
 * an explicit timeout per attempt, a per-upstream retry policy, a response
 * size cap, a polite gap between requests, cookies when a session needs them,
 * and redirects followed only within the host that was asked.
 */
export class HttpClient {
  private readonly sleep: Sleep;
  private readonly clock: Clock;
  private readonly pacer: Pacer;
  private readonly maxRedirects: number;

  constructor(private readonly options: HttpClientOptions) {
    this.sleep = options.sleep ?? realSleep;
    this.clock = options.clock ?? systemClock;
    this.pacer = new Pacer(options.requestGapMs ?? 0, this.sleep, this.clock);
    this.maxRedirects = options.maxRedirects ?? 5;
  }

  get upstream(): Upstream {
    return this.options.upstream;
  }

  async getText(
    url: string,
    extra: Omit<HttpRequest, 'method' | 'url'> = {},
  ): Promise<HttpResponse> {
    return this.request({ ...extra, method: 'GET', url });
  }

  async postForm(
    url: string,
    form: readonly (readonly [string, string])[],
    extra: Omit<HttpRequest, 'method' | 'url' | 'form'> = {},
  ): Promise<HttpResponse> {
    return this.request({ ...extra, method: 'POST', url, form });
  }

  /**
   * Posts a form whose answer is a file, and keeps the bytes as they came.
   * Redirects are followed as for any request, so a download page that
   * forwards to the file (OA Framework's `OADownload.jsp`) is read through.
   */
  downloadForm(
    url: string,
    form: readonly (readonly [string, string])[],
    extra: Omit<HttpRequest, 'method' | 'url' | 'form'> = {},
  ): Promise<HttpDownload> {
    return this.download({ ...extra, method: 'POST', url, form });
  }

  async download(req: HttpRequest): Promise<HttpDownload> {
    const response = await this.exchange(req);
    return {
      url: response.url,
      status: response.status,
      contentType: response.contentType,
      filename: dispositionFilename(response.contentDisposition),
      bytes: new Uint8Array(response.body),
    };
  }

  async request(req: HttpRequest): Promise<HttpResponse> {
    const response = await this.exchange(req);
    return {
      url: response.url,
      status: response.status,
      contentType: response.contentType,
      ...(response.etag === undefined ? {} : { etag: response.etag }),
      ...(response.lastModified === undefined ? {} : { lastModified: response.lastModified }),
      text: decodeBody(response.body, response.contentType),
    };
  }

  private async exchange(req: HttpRequest): Promise<RawResponse> {
    const policy = this.options.retry;
    await this.waiting(req, this.pacer.wait(req.signal));
    try {
      for (let attempt = 1; ; attempt += 1) {
        const canRetry = attempt < policy.attempts;
        let result: AttemptResult;
        try {
          result = await this.attempt(req);
        } catch (caught) {
          const failure = this.classify(ensureError(caught), req);
          const retryable =
            failure instanceof UpstreamTransportError &&
            policy.retryOnTransportFailure &&
            policy.retryMethods.includes(req.method) &&
            (failure.reason === 'timeout' || failure.reason === 'network');
          if (!canRetry || !retryable) {
            throw failure;
          }
          await this.waiting(req, this.backoff(attempt, null, undefined, req.signal));
          continue;
        }
        const { response } = result;
        if (isSuccess(response.status) || req.acceptStatus?.includes(response.status) === true) {
          return response;
        }
        if (canRetry && isRetryableStatus(policy, req.method, response.status)) {
          await this.waiting(
            req,
            this.backoff(attempt, response.status, result.retryAfter, req.signal),
          );
          continue;
        }
        throw new UpstreamHttpError(this.options.upstream, response.url, response.status);
      }
    } finally {
      this.pacer.markFinished();
    }
  }

  private async backoff(
    attempt: number,
    status: number | null,
    retryAfter: string | undefined,
    signal: AbortSignal | undefined,
  ): Promise<void> {
    const wait = retryDelayMs(this.options.retry, attempt, { status, retryAfter }, this.clock());
    await this.sleep(wait, signal);
  }

  /**
   * Awaits a pause (pacing or backoff). A caller who aborts during it gets the
   * same typed `aborted` failure as one who aborts mid-request, not a bare
   * `AbortError` from the timer.
   */
  private async waiting(req: HttpRequest, pause: Promise<void>): Promise<void> {
    try {
      await pause;
    } catch (caught) {
      const error = ensureError(caught);
      if (req.signal?.aborted === true) {
        throw new UpstreamTransportError(this.options.upstream, req.url, 'aborted', error);
      }
      throw error;
    }
  }

  private async attempt(req: HttpRequest): Promise<AttemptResult> {
    const timeoutMs = req.timeoutMs ?? this.options.timeoutMs;
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = req.signal === undefined ? timeout : AbortSignal.any([timeout, req.signal]);
    const origin = new URL(req.url);
    let url = origin;
    let method = req.method;
    let body = req.form === undefined ? undefined : encodeForm(req.form);
    let lastStatus = 0;

    for (let hop = 0; hop <= this.maxRedirects; hop += 1) {
      const response = await request(url, {
        method,
        headers: this.headersFor(url, req, body !== undefined),
        body,
        signal,
        headersTimeout: req.idleTimeoutMs ?? timeoutMs,
        bodyTimeout: req.idleTimeoutMs ?? timeoutMs,
        ...(this.options.dispatcher === undefined ? {} : { dispatcher: this.options.dispatcher }),
      });
      this.options.cookieJar?.store(url, headerValues(response.headers, 'set-cookie'));
      const location = headerValue(response.headers, 'location');

      if (REDIRECT_STATUSES.has(response.statusCode) && location !== undefined) {
        lastStatus = response.statusCode;
        await discardBody(response.body);
        const next = redirectDestination(
          location,
          url,
          origin,
          this.options.upgradeInsecureRedirects,
        );
        if (
          !isSameHost(origin, next) ||
          (this.options.sameOriginRedirects === true && next.origin !== origin.origin)
        ) {
          throw new UpstreamHttpError(
            this.options.upstream,
            url.href,
            response.statusCode,
            `redirect to ${next.host} refused`,
          );
        }
        // Browsers turn a 303, and a 301/302 answering a POST, into a plain GET.
        if (response.statusCode === 303 || (response.statusCode <= 302 && method === 'POST')) {
          method = 'GET';
          body = undefined;
        }
        url = next;
        continue;
      }

      const readable =
        isSuccess(response.statusCode) || req.acceptStatus?.includes(response.statusCode) === true;
      let content: Buffer = Buffer.alloc(0);
      if (readable) {
        content = await readBodyCapped(
          response.body,
          response.headers,
          req.maxResponseBytes ?? this.options.maxResponseBytes,
        );
      } else {
        await discardBody(response.body);
      }
      return {
        response: {
          url: url.href,
          status: response.statusCode,
          contentType: headerValue(response.headers, 'content-type') ?? '',
          contentDisposition: headerValue(response.headers, 'content-disposition') ?? '',
          etag: headerValue(response.headers, 'etag'),
          lastModified: headerValue(response.headers, 'last-modified'),
          body: content,
        },
        retryAfter: headerValue(response.headers, 'retry-after'),
      };
    }
    throw new UpstreamHttpError(this.options.upstream, url.href, lastStatus, 'too many redirects');
  }
  private headersFor(url: URL, req: HttpRequest, hasForm: boolean): Record<string, string> {
    const headers: Record<string, string> = {
      'user-agent': this.options.userAgent,
      ...lowerCaseKeys(this.options.headers ?? {}),
      ...lowerCaseKeys(req.headers ?? {}),
    };
    if (hasForm) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
    }
    const cookie = this.options.cookieJar?.cookieHeader(url);
    if (cookie !== undefined) {
      headers.cookie = cookie;
    }
    return headers;
  }

  private classify(error: Error, req: HttpRequest): UpstreamError {
    if (error instanceof UpstreamError) {
      return error;
    }
    const upstream = this.options.upstream;
    if (req.signal?.aborted === true) {
      return new UpstreamTransportError(upstream, req.url, 'aborted', error);
    }
    if (error instanceof BodyTooLargeError) {
      return new UpstreamTransportError(upstream, req.url, 'too_large', error);
    }
    // Our own attempt budget aborts as `TimeoutError`/`AbortError` (the caller's
    // signal was checked above); undici's parser timeouts carry "Timeout" in the name.
    if (error.name === 'AbortError' || /timeout/iu.test(error.name)) {
      return new UpstreamTransportError(upstream, req.url, 'timeout', error);
    }
    return new UpstreamTransportError(upstream, req.url, 'network', error);
  }
}

function isSuccess(status: number): boolean {
  return status >= 200 && status < 300;
}
