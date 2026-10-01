import { UpstreamParseError } from '../errors.js';
import { HttpClient } from '../http/http-client.js';
import type { TransportOptions } from '../http/http-types.js';
import { EBRD_RETRY_POLICY } from '../http/retry-policy.js';
import { parseHtml } from '../html/dom.js';
import type { EbrdConfig } from './config.js';
import { type EbrdDetail, isEbrdNoticePage, parseEbrdDetail } from './detail-parser.js';
import { type EbrdRow, isEbrdListingPage, parseEbrdListing } from './listing-parser.js';

/** ECEPP notice ids are plain integers; anything else is not asked for. */
const DISPLAY_ID = /^\d+$/u;

/**
 * The EBRD Client e-Procurement Portal. Unlike ADB it answers an ordinary
 * client: no session, no signed state. The whole list is one GET and each
 * notice a plain GET by id. Its sign-in exists only for downloading tender
 * documents or bidding; this client never touches it and reads only what a
 * signed-out visitor sees.
 *
 * Requests are paced a second apart and retried at most once (see
 * `EBRD_RETRY_POLICY`): the portal's rate limiter bans the caller's IP.
 */
export class EbrdClient {
  private readonly http: HttpClient;

  constructor(
    private readonly config: EbrdConfig,
    transport: TransportOptions = {},
    singleAttempt = false,
  ) {
    this.http = new HttpClient({
      upstream: 'ebrd',
      userAgent: config.userAgent,
      timeoutMs: config.timeoutMs,
      retry: singleAttempt ? { ...EBRD_RETRY_POLICY, attempts: 1 } : EBRD_RETRY_POLICY,
      maxResponseBytes: config.maxResponseBytes,
      headers: { accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-GB,en;q=0.9' },
      requestGapMs: config.requestGapMs,
      ...transport,
    });
  }

  /** Every row of the one listing page, live and closed alike. */
  async fetchListing(signal?: AbortSignal): Promise<EbrdRow[]> {
    const response = await this.http.getText(this.config.listUrl, { signal });
    const page = parseHtml(response.text);
    if (!isEbrdListingPage(page)) {
      throw new UpstreamParseError('ebrd', 'listing', 'page carries no notice table', response.url);
    }
    return parseEbrdListing(page);
  }

  /** The public page of one notice. */
  noticeUrl(displayId: string): string {
    return this.config.noticeUrlTemplate.replace('{id}', encodeURIComponent(displayId));
  }

  /** The labelled fields of one notice page. */
  async fetchDetail(displayId: string, signal?: AbortSignal): Promise<EbrdDetail> {
    if (!DISPLAY_ID.test(displayId)) {
      throw new UpstreamParseError('ebrd', `notice ${displayId}`, 'not a notice id');
    }
    const response = await this.http.getText(this.noticeUrl(displayId), { signal });
    const detail = parseEbrdDetail(response.text);
    if (!isEbrdNoticePage(detail)) {
      throw new UpstreamParseError(
        'ebrd',
        `notice ${displayId}`,
        'response is not a notice page',
        response.url,
      );
    }
    return detail;
  }
}
