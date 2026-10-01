import { ensureError } from '@pintell/contracts';

import { type UpstreamFailure, expectUpstreamFailure } from '../errors.js';
import { HttpClient } from '../http/http-client.js';
import type { TransportOptions } from '../http/http-types.js';
import { STAFF_PAGE_RETRY_POLICY } from '../http/retry-policy.js';
import type { StaffPageConfig } from './config.js';
import { type StaffPageContent, parseStaffPage, staffPageUrl } from './staff-page.js';

/** Statuses meaning "this person has no author page" — most staff do not blog. */
const ABSENT_STATUSES = [404, 410];

/**
 * The outcome of one lookup. `not_found` is a normal answer worth recording so
 * the person is not asked for again every run; `failed` is an outage worth
 * retrying later. The legacy lookup folded both into "not found", so one bad
 * minute upstream marked people as having no page.
 */
export type StaffPageLookup =
  | ({ readonly status: 'found'; readonly url: string } & StaffPageContent)
  | { readonly status: 'not_found'; readonly url: string }
  | { readonly status: 'no_url' }
  | { readonly status: 'failed'; readonly url: string; readonly error: UpstreamFailure };

/** One GET per person on the Bank's own domain: no model, no key, no quota. */
export class StaffPageClient {
  private readonly http: HttpClient;

  constructor(
    private readonly config: StaffPageConfig,
    transport: TransportOptions = {},
  ) {
    this.http = new HttpClient({
      upstream: 'worldbank-staff',
      userAgent: config.userAgent,
      timeoutMs: config.timeoutMs,
      retry: STAFF_PAGE_RETRY_POLICY,
      maxResponseBytes: config.maxResponseBytes,
      headers: { accept: 'text/html,application/xhtml+xml' },
      ...transport,
    });
  }

  async lookup(name: string, signal?: AbortSignal): Promise<StaffPageLookup> {
    const url = staffPageUrl(name, this.config.baseUrl);
    if (url === null) {
      return { status: 'no_url' };
    }
    try {
      const response = await this.http.getText(url, { acceptStatus: ABSENT_STATUSES, signal });
      if (ABSENT_STATUSES.includes(response.status)) {
        return { status: 'not_found', url };
      }
      return { status: 'found', url, ...parseStaffPage(response.text, name) };
    } catch (caught) {
      return { status: 'failed', url, error: expectUpstreamFailure(ensureError(caught)) };
    }
  }
}
