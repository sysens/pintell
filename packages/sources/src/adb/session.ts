import { UpstreamParseError } from '../errors.js';
import type { CookieJar } from '../http/cookie-jar.js';
import type { HttpClient } from '../http/http-client.js';
import type { HttpDownload, HttpResponse } from '../http/http-types.js';
import { type HtmlDocument, parseHtml } from '../html/dom.js';
import type { AdbConfig } from './config.js';
import { readFormState, replayForm } from './form-state.js';
import { clearanceCookies, type ImpervaUnblocker, isImpervaChallenge } from './imperva.js';
import type { FormEvent } from './tokens.js';

/** A CMS page plus the URL that served it — the state every signed postback replays. */
export interface AdbPageState {
  readonly url: string;
  readonly document: HtmlDocument;
}

/** How a session gets past Imperva's check: a browser, and the jar its cookies go into. */
export interface ImpervaGuard {
  readonly unblocker: ImpervaUnblocker;
  readonly jar: CookieJar;
}

/** Browser clearances one session may ask for; a check that keeps coming back is not passed by more. */
const MAX_CLEARANCES = 2;

/**
 * One guest session of the Consultant Management System: pages read and
 * postbacks replayed through one cookie-bound HTTP client, so every signed
 * value a page carries is posted back in the session that signed it.
 *
 * Imperva's check, when it answers instead of the CMS, is passed once in a
 * browser (`ImpervaGuard`) and the same request is sent again: Imperva stops
 * it before the CMS sees it, so the page state it replays is still current.
 */
export class CmsSession {
  /** The browser's user agent once a clearance was taken: Imperva's cookies are bound to it. */
  private userAgent: string | undefined;
  private clearances = 0;

  constructor(
    private readonly http: HttpClient,
    /** Cap and time budget for one attachment, well above what a CMS page needs. */
    private readonly files: Pick<AdbConfig, 'maxFileBytes' | 'fileTimeoutMs'>,
    private readonly guard?: ImpervaGuard,
  ) {}

  async get(url: string, signal: AbortSignal | undefined): Promise<AdbPageState> {
    const response = await this.past(
      url,
      () => this.http.getText(url, { headers: this.agent(), signal }),
      (answer) => answer.text,
      signal,
    );
    return { url: response.url, document: parseHtml(response.text) };
  }

  /**
   * Replays the page's own form with `event` layered on top. `drop` removes
   * controls the page rendered but the next request must not carry (a filter
   * box ticked by the previous search).
   */
  async post(
    state: AdbPageState,
    event: FormEvent,
    drop: readonly string[],
    signal: AbortSignal | undefined,
  ): Promise<AdbPageState> {
    const form = readFormState(state.document, state.url);
    const response = await this.past(
      form.action,
      () =>
        this.http.postForm(form.action, replayForm(form, event, drop), {
          headers: { referer: form.action, ...this.agent() },
          signal,
        }),
      (answer: HttpResponse) => answer.text,
      signal,
    );
    return { url: response.url, document: parseHtml(response.text) };
  }

  /**
   * Downloads the file an attachment link posts for. The CMS answers the post
   * with a redirect to `OADownload.jsp`, which serves the bytes; an HTML
   * answer is an error page served with status 200, never the file.
   */
  async download(
    state: AdbPageState,
    event: FormEvent,
    signal: AbortSignal | undefined,
  ): Promise<HttpDownload> {
    const form = readFormState(state.document, state.url);
    const file = await this.past(
      form.action,
      () =>
        this.http.downloadForm(form.action, replayForm(form, event), {
          headers: { referer: form.action, accept: '*/*', ...this.agent() },
          maxResponseBytes: this.files.maxFileBytes,
          timeoutMs: this.files.fileTimeoutMs,
          signal,
        }),
      (answer: HttpDownload) =>
        answer.contentType.toLowerCase().startsWith('text/html')
          ? new TextDecoder().decode(answer.bytes)
          : '',
      signal,
    );
    if (file.contentType.toLowerCase().startsWith('text/html') || file.bytes.byteLength === 0) {
      throw new UpstreamParseError(
        'adb',
        'attachment',
        'answered with a page, not a file',
        file.url,
      );
    }
    return file;
  }

  private agent(): Record<string, string> {
    return this.userAgent === undefined ? {} : { 'user-agent': this.userAgent };
  }

  /** Sends the request; Imperva's check in its place is passed once in a browser and the request repeated. */
  private async past<T>(
    url: string,
    send: () => Promise<T>,
    text: (answer: T) => string,
    signal: AbortSignal | undefined,
  ): Promise<T> {
    const first = await send();
    if (!isImpervaChallenge(text(first))) return first;
    if (this.guard === undefined || this.clearances >= MAX_CLEARANCES)
      throw new UpstreamParseError(
        'adb',
        'imperva',
        this.guard === undefined
          ? 'Imperva answered with its browser check (no browser configured)'
          : 'Imperva kept answering with its browser check',
        url,
      );
    this.clearances += 1;
    const clearance = await this.guard.unblocker.clearance(signal);
    this.guard.jar.store(new URL(url), clearanceCookies(clearance));
    this.userAgent = clearance.userAgent;
    const again = await send();
    if (isImpervaChallenge(text(again)))
      throw new UpstreamParseError(
        'adb',
        'imperva',
        'Imperva answered with its browser check after a browser cleared it',
        url,
      );
    return again;
  }
}
