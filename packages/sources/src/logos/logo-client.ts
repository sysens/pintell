import { ensureError } from '@pintell/contracts';

import { expectUpstreamFailure } from '../errors.js';
import { parseHtml } from '../html/dom.js';
import { HttpClient } from '../http/http-client.js';
import type { HttpDownload, TransportOptions } from '../http/http-types.js';
import { WEBSITE_RETRY_POLICY } from '../http/retry-policy.js';
import { DEFAULT_USER_AGENT, RESPONSE_CAPS } from '../shared/config.js';
import type { BankIdentity } from './identity.js';

export interface LogoClientConfig {
  readonly userAgent: string;
  readonly timeoutMs: number;
  readonly maxPageBytes: number;
  readonly maxLogoBytes: number;
}

export const DEFAULT_LOGO_CLIENT_CONFIG: LogoClientConfig = {
  userAgent: DEFAULT_USER_AGENT,
  timeoutMs: 30_000,
  maxPageBytes: RESPONSE_CAPS.htmlPage,
  maxLogoBytes: RESPONSE_CAPS.logo,
};

/** The file a bank serves as its logo, not yet checked (the host decides what it may keep). */
export interface FetchedLogo {
  readonly file: HttpDownload;
  /** `page` when the page named it, `fallback` when the declared address was used instead. */
  readonly located: 'page' | 'fallback';
  /** Why the page's own logo was not used, when it was not. */
  readonly problem: string | null;
}

/**
 * Reads each bank's logo where its adapter says it lives: the page first, so
 * a moved file is followed, then the declared fallback when the page cannot be
 * read, names no logo, or names one that cannot be downloaded.
 */
export class LogoClient {
  constructor(
    private readonly config: LogoClientConfig = DEFAULT_LOGO_CLIENT_CONFIG,
    private readonly transport: TransportOptions = {},
  ) {}

  async fetch(identity: BankIdentity, signal?: AbortSignal): Promise<FetchedLogo> {
    const http = new HttpClient({
      upstream: identity.upstream,
      userAgent: this.config.userAgent,
      timeoutMs: this.config.timeoutMs,
      retry: WEBSITE_RETRY_POLICY,
      maxResponseBytes: this.config.maxPageBytes,
      headers: { 'accept-language': 'en' },
      ...this.transport,
    });
    const { logo } = identity;
    let problem: string;
    try {
      const page = await http.getText(logo.pageUrl, { signal });
      const named = logo.find(parseHtml(page.text), page.url);
      if (named !== null) {
        return { file: await this.download(http, named, signal), located: 'page', problem: null };
      }
      problem = `${logo.pageUrl} names no logo`;
    } catch (caught) {
      problem = expectUpstreamFailure(ensureError(caught)).message;
    }
    return {
      file: await this.download(http, logo.fallbackUrl, signal),
      located: 'fallback',
      problem,
    };
  }

  private download(http: HttpClient, url: string, signal?: AbortSignal): Promise<HttpDownload> {
    return http.download({
      method: 'GET',
      url,
      headers: { accept: 'image/svg+xml,image/png,image/gif,image/webp,image/jpeg;q=0.9' },
      maxResponseBytes: this.config.maxLogoBytes,
      signal,
    });
  }
}
