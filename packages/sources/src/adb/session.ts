import { UpstreamParseError } from '../errors.js';
import type { HttpClient } from '../http/http-client.js';
import type { HttpDownload } from '../http/http-types.js';
import { type HtmlDocument, parseHtml } from '../html/dom.js';
import type { AdbConfig } from './config.js';
import { readFormState, replayForm } from './form-state.js';
import type { FormEvent } from './tokens.js';

/** A CMS page plus the URL that served it — the state every signed postback replays. */
export interface AdbPageState {
  readonly url: string;
  readonly document: HtmlDocument;
}

/**
 * One guest session of the Consultant Management System: pages read and
 * postbacks replayed through one cookie-bound HTTP client, so every signed
 * value a page carries is posted back in the session that signed it.
 */
export class CmsSession {
  constructor(
    private readonly http: HttpClient,
    /** Cap and time budget for one attachment, well above what a CMS page needs. */
    private readonly files: Pick<AdbConfig, 'maxFileBytes' | 'fileTimeoutMs'>,
  ) {}

  async get(url: string, signal: AbortSignal | undefined): Promise<AdbPageState> {
    const response = await this.http.getText(url, { signal });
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
    const response = await this.http.postForm(form.action, replayForm(form, event, drop), {
      headers: { referer: form.action },
      signal,
    });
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
    const file = await this.http.downloadForm(form.action, replayForm(form, event), {
      headers: { referer: form.action, accept: '*/*' },
      maxResponseBytes: this.files.maxFileBytes,
      timeoutMs: this.files.fileTimeoutMs,
      signal,
    });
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
}
