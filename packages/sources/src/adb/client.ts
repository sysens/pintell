import { ensureError } from '@pintell/contracts';

import { type UpstreamFailure, expectUpstreamFailure } from '../errors.js';
import { CookieJar } from '../http/cookie-jar.js';
import { HttpClient } from '../http/http-client.js';
import type { TransportOptions } from '../http/http-types.js';
import { ADB_RETRY_POLICY } from '../http/retry-policy.js';
import type { AdbConfig } from './config.js';
import { type CsrnRead, type CsrnReadOptions, readCsrn } from './csrn-reader.js';
import type { Facet } from './facet.js';
import { facetAssignments } from './facet-walk.js';
import type { ImpervaUnblocker } from './imperva.js';
import { type CsrnRow, nextPageEvent, parseListingRows } from './listing-parser.js';
import { type AdbPageState, CmsSession } from './session.js';

export interface ListingPage {
  readonly pageNumber: number;
  readonly rows: readonly CsrnRow[];
  /** Rows whose id could not be read and were dropped rather than guessed. */
  readonly dropped: number;
  readonly hasNext: boolean;
  /** Opaque to callers: the state this page's row tokens are signed against. */
  readonly state: AdbPageState;
}

export type ListingPageResult =
  | { readonly ok: true; readonly page: ListingPage }
  | { readonly ok: false; readonly pageNumber: number; readonly error: UpstreamFailure };

/**
 * ADB's Consultant Management System, read as a guest.
 *
 * ADB publishes no procurement API, and Cloudflare bot management closes
 * www.adb.org's tender search and its RSS/CSV exports to every non-browser
 * client (all four answered 403, measured 2026-08-17). The CSRN listing inside
 * the CMS is the half that answers a plain client, with no login.
 *
 * It is an Oracle E-Business Suite OA Framework application: every interaction
 * POSTs the whole form back, and the values selecting a row or a page are
 * MAC-signed, so pagination follows each "Next 25" link's own signed value, in
 * order, within one cookie-bound session. One listing page's state can open
 * many profile pages, their tabs and their files, and still paginate
 * afterwards, so a walk is one pass with the profile reads interleaved.
 */
export class AdbCmsClient {
  private readonly session: CmsSession;

  /** `unblocker` passes Imperva's check in a browser when it answers instead of the CMS. */
  constructor(
    private readonly config: AdbConfig,
    transport: TransportOptions = {},
    unblocker?: ImpervaUnblocker,
  ) {
    const jar = new CookieJar(transport.clock);
    const http = new HttpClient({
      upstream: 'adb',
      userAgent: config.userAgent,
      timeoutMs: config.timeoutMs,
      retry: ADB_RETRY_POLICY,
      maxResponseBytes: config.maxResponseBytes,
      headers: { accept: 'text/html,application/xhtml+xml', 'accept-language': 'en-US,en;q=0.9' },
      cookieJar: jar,
      requestGapMs: config.requestGapMs,
      ...transport,
    });
    this.session = new CmsSession(
      http,
      config,
      unblocker === undefined ? undefined : { unblocker, jar },
    );
  }

  /**
   * The listing, newest page first, up to `maxPages`. A page that cannot be
   * fetched is yielded as a failure — but unlike the World Bank walk this one
   * cannot skip ahead: the next page's signed offset lives only in the page
   * that failed, so a failure ends the walk. For an open-notices-only listing
   * the next run starting over from page one loses nothing.
   */
  async *iterateListingPages(options: {
    readonly maxPages: number;
    readonly signal?: AbortSignal;
  }): AsyncGenerator<ListingPageResult> {
    let state: AdbPageState;
    try {
      state = await this.session.get(this.config.homeUrl, options.signal);
    } catch (caught) {
      yield { ok: false, pageNumber: 1, error: expectUpstreamFailure(ensureError(caught)) };
      return;
    }
    for (let pageNumber = 1; pageNumber <= options.maxPages; pageNumber += 1) {
      const { rows, dropped } = parseListingRows(state.document);
      const next = nextPageEvent(state.document);
      yield { ok: true, page: { pageNumber, rows, dropped, hasNext: next !== null, state } };
      if (rows.length === 0 || next === null || pageNumber === options.maxPages) {
        return;
      }
      try {
        state = await this.session.post(state, next, [], options.signal);
      } catch (caught) {
        yield {
          ok: false,
          pageNumber: pageNumber + 1,
          error: expectUpstreamFailure(ensureError(caught)),
        };
        return;
      }
    }
  }

  /**
   * Reads a row's profile, every tab it offers and — when `files` is given —
   * the files those tabs list (`readCsrn`). Must be called against the page
   * the row came from, since its tokens are signed for that state. An expired
   * state answers with the search page and status 200, reported as an
   * `UpstreamParseError`.
   */
  readCsrn(page: ListingPage, row: CsrnRow, options: CsrnReadOptions): Promise<CsrnRead> {
    return readCsrn(this.session, page.state, row, options);
  }

  /**
   * `csrnId → [label, …]` as one of the listing's filters files them
   * (`facetAssignments`). The profile's "Country of assignment" is empty for
   * most notices, but the country filter still knows, and a notice can sit
   * under several countries; the sector filter is the only place a CSRN's
   * sector is published at all.
   */
  assignments(facet: Facet, signal?: AbortSignal): Promise<Map<string, string[]>> {
    return facetAssignments(this.session, this.config.homeUrl, facet, this.config.maxPages, signal);
  }
}
