import { z } from 'zod';
import { UpstreamParseError } from '../errors.js';
import { parseHtml, textOf } from '../html/dom.js';
import { CookieJar } from '../http/cookie-jar.js';
import { HttpClient } from '../http/http-client.js';
import type { HttpDownload, HttpResponse, TransportOptions } from '../http/http-types.js';
import { EBRD_RETRY_POLICY } from '../http/retry-policy.js';
import { RESPONSE_CAPS } from '../shared/config.js';
import type { EbrdConfig } from './config.js';
import { parseEbrdDetail, isEbrdNoticePage, type EbrdDetail } from './detail-parser.js';
import { parseEbrdListing, isEbrdListingPage, type EbrdRow } from './listing-parser.js';
import {
  ebrdLoginForm,
  hasLoginForm,
  hasMfaForm,
  portalLoginUrl,
  portalRedirect,
} from './http-login.js';
import { completeEbrdMfa } from './http-mfa.js';
import { systemClock } from '../http/timing.js';
import { accessOpportunityUrl, eceppUrl, exerciseUrl } from './opportunity-page.js';
import type {
  EbrdOpportunity,
  EbrdOpportunityOptions,
  EbrdSessionEvent,
} from './opportunity-types.js';
import { diagnosePage, EceppPageError } from './page-diagnosis.js';

/**
 * A tender file is read whole in one request, and ECEPP serves files slowly:
 * an 82 MB archive arrived at 120 to 180 KB/s (measured 2026-11-17), eleven
 * minutes of steady transfer that a ten-minute budget cut off and started over
 * on the next proxy. So silence ends a transfer, not its length: no byte for a
 * minute is a dead connection, while a file that keeps arriving gets the time
 * its size ceiling needs at about 100 KB/s.
 */
const FILE_IDLE_TIMEOUT_MS = 60_000;
/** Budgets: a document's ceiling (60 MiB) at ~70 KB/s, an archive's (300 MiB) at ~115 KB/s. */
const FILE_TIMEOUT_MS = 900_000;
const ARCHIVE_TIMEOUT_MS = 2_700_000;

/** One HTTP cookie session per proxy; no browser process or page scripts. */
export class EbrdHttpSession {
  private http: HttpClient;
  private initialized = false;

  constructor(
    private readonly config: EbrdConfig,
    private readonly options: EbrdOpportunityOptions = {},
    private readonly transport: TransportOptions = {},
  ) {
    this.http = this.createHttp();
  }

  noticeUrl(id: string): string {
    return this.config.noticeUrlTemplate.replace('{id}', z.string().regex(/^\d+$/u).parse(id));
  }

  /** Forgets every cookie and the sign-in, so the next request starts a new session. */
  reset(): void {
    this.http = this.createHttp();
    this.initialized = false;
  }

  async fetchListing(signal?: AbortSignal): Promise<EbrdRow[]> {
    const page = await this.readParsed(
      this.config.listUrl,
      'listing',
      (response) => {
        const html = parseHtml(response.text);
        return isEbrdListingPage(html) ? html : null;
      },
      signal,
    );
    return parseEbrdListing(page);
  }

  fetchDetail(id: string, signal?: AbortSignal): Promise<EbrdDetail> {
    return this.readParsed(this.noticeUrl(id), 'notice', noticeDetail, signal);
  }

  async open(id: string, signal?: AbortSignal): Promise<EbrdOpportunity> {
    const url = this.noticeUrl(id);
    const notice = await this.readParsed(
      url,
      'notice',
      (response) => {
        const detail = noticeDetail(response);
        return detail === null ? null : { detail, response };
      },
      signal,
    );
    const { detail } = notice;
    if (detail.exerciseName === '')
      throw new UpstreamParseError(
        'ebrd',
        'notice',
        'notice does not identify a procurement exercise',
      );
    let opened = await this.read(
      accessOpportunityUrl(notice.response.text, notice.response.url),
      'opportunity',
      signal,
    );
    if (new URL(opened.url).pathname !== '/delta/select/questionnaireResponse.html') {
      opened = await this.read(exerciseUrl(opened.text, detail, opened.url), 'opportunity', signal);
    }
    const text = textOf(parseHtml(opened.text).$.root()[0]).toLocaleLowerCase('en');
    if (
      !text.includes(detail.exerciseName.toLocaleLowerCase('en')) &&
      (detail.eceppId === '' || !text.includes(detail.eceppId))
    ) {
      throw new UpstreamParseError(
        'ebrd',
        'opportunity',
        'opened page does not identify the exercise',
      );
    }
    return {
      displayNoticeId: id,
      eceppId: detail.eceppId,
      exerciseName: detail.exerciseName,
      url: opened.url,
      stage: 'opportunity-opened',
    };
  }

  /** One portal page by GET in the signed-in session. Never submits a form. */
  async readPage(url: string, signal?: AbortSignal): Promise<HttpResponse> {
    await this.initialize(signal);
    return this.read(url, 'portal', signal);
  }

  /**
   * One file by GET in the signed-in session. A page served in its place (a
   * sign-in, an error) fails as a session failure, so the session is renewed.
   * An archive gets the archive ceiling and time: its documents are taken out
   * on the host, each under the document ceiling.
   */
  async download(url: string, signal?: AbortSignal, archive = false): Promise<HttpDownload> {
    eceppUrl(url, this.config.listUrl);
    await this.initialize(signal);
    const file = await this.http.download({
      method: 'GET',
      url,
      headers: { accept: '*/*' },
      maxResponseBytes: archive ? RESPONSE_CAPS.archive : RESPONSE_CAPS.document,
      timeoutMs: archive ? ARCHIVE_TIMEOUT_MS : FILE_TIMEOUT_MS,
      idleTimeoutMs: FILE_IDLE_TIMEOUT_MS,
      signal,
    });
    if (file.contentType.toLowerCase().startsWith('text/html') || file.bytes.byteLength === 0) {
      throw new UpstreamParseError('ebrd', 'download', 'answered with a page, not a file');
    }
    return file;
  }

  private createHttp(): HttpClient {
    return new HttpClient({
      upstream: 'ebrd',
      userAgent: this.config.userAgent,
      timeoutMs: this.options.timeoutMs ?? this.config.timeoutMs,
      maxResponseBytes: this.config.maxResponseBytes,
      retry: { ...EBRD_RETRY_POLICY, attempts: 1 },
      headers: { accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-GB,en;q=0.9' },
      requestGapMs: this.options.requestGapMs ?? this.config.requestGapMs,
      cookieJar: new CookieJar(this.transport.clock),
      sameOriginRedirects: true,
      upgradeInsecureRedirects: true,
      ...this.transport,
    });
  }

  /**
   * One request whose answer must parse. ECEPP answers a session it no longer
   * honours with some other page (signed out, an error, the home page) rather
   * than a login form, so an answer that does not parse starts a new session,
   * signs in again and resumes this very request once.
   */
  private async readParsed<T>(
    url: string,
    request: EbrdSessionEvent['request'],
    parse: (page: HttpResponse) => T | null,
    signal?: AbortSignal,
  ): Promise<T> {
    await this.initialize(signal);
    const first = await this.read(url, 'portal', signal);
    const parsed = parse(first);
    if (parsed !== null) return parsed;
    const stale = diagnosePage(first);
    this.reset();
    await this.initialize(signal);
    const again = await this.read(url, 'portal', signal);
    const resumed = parse(again);
    if (resumed === null)
      throw new EceppPageError(
        request,
        'unexpected page after a fresh sign-in',
        diagnosePage(again),
      );
    this.options.onSession?.({ kind: 'relogin', request, page: stale });
    return resumed;
  }

  private async initialize(signal?: AbortSignal): Promise<void> {
    if (this.initialized) return;
    const entry = new URL('/delta/mainMenu.html', this.config.listUrl).href;
    await this.read(entry, 'portal', signal);
    this.initialized = true;
  }

  private async read(
    url: string,
    phase: 'portal' | 'opportunity',
    signal?: AbortSignal,
  ): Promise<HttpResponse> {
    eceppUrl(url, this.config.listUrl);
    let page = await this.follow(await this.http.getText(url, { signal }), signal);
    const loginLink = portalLoginUrl(page.text, page.url);
    if (
      new URL(url).pathname === '/delta/mainMenu.html' &&
      !hasLoginForm(page.text) &&
      loginLink !== null
    )
      page = await this.follow(await this.http.getText(loginLink, { signal }), signal);
    const form = ebrdLoginForm(page.text, page.url, this.options.credentials);
    if (form === null && !hasMfaForm(page.text)) {
      if (new URL(page.url).pathname.startsWith('/cas/'))
        throw new EceppPageError('login', 'additional verification required', diagnosePage(page));
      return page;
    }
    if (form !== null) {
      page = await this.follow(
        await this.http.postForm(form.action, form.fields, {
          signal,
          headers: { origin: new URL(form.action).origin, referer: page.url },
        }),
        signal,
      );
    }
    if (hasMfaForm(page.text)) {
      page = await completeEbrdMfa(
        {
          http: this.http,
          follow: (moved: HttpResponse, aborted?: AbortSignal) => this.follow(moved, aborted),
          now: () => (this.transport.clock ?? systemClock)(),
        },
        this.options.otp,
        page,
        signal,
      );
    }
    if (
      hasLoginForm(page.text) ||
      new URL(page.url).pathname.startsWith('/cas/') ||
      portalLoginUrl(page.text, page.url) !== null
    ) {
      throw new EceppPageError(
        'login',
        'login failed or additional verification required',
        diagnosePage(page),
      );
    }
    this.options.onLogin?.(phase);
    // Resume the original GET once; a bad/expired session never loops on the password.
    page = await this.follow(await this.http.getText(url, { signal }), signal);
    if (
      hasLoginForm(page.text) ||
      (new URL(url).pathname === '/delta/mainMenu.html' &&
        portalLoginUrl(page.text, page.url) !== null) ||
      new URL(page.url).pathname.startsWith('/cas/')
    ) {
      throw new EceppPageError(
        'login',
        'authenticated session was not retained',
        diagnosePage(page),
      );
    }
    return page;
  }

  private async follow(page: HttpResponse, signal?: AbortSignal): Promise<HttpResponse> {
    const visited = new Set<string>();
    for (let hop = 0; hop < 5; hop++) {
      const destination = portalRedirect(page.text, page.url);
      if (destination === null) return page;
      if (visited.has(destination))
        throw new UpstreamParseError('ebrd', 'navigation', 'redirect loop');
      visited.add(destination);
      page = await this.http.getText(destination, { signal });
    }
    throw new UpstreamParseError('ebrd', 'navigation', 'too many HTML redirects');
  }
}

function noticeDetail(response: HttpResponse): EbrdDetail | null {
  const detail = parseEbrdDetail(response.text);
  return isEbrdNoticePage(detail) ? detail : null;
}
