import { ensureError, type JsonObject, type JsonValue } from '@pintell/contracts';

import {
  type RowIssue,
  type UpstreamFailure,
  UpstreamParseError,
  expectUpstreamFailure,
} from '../errors.js';
import { HttpClient } from '../http/http-client.js';
import type { TransportOptions } from '../http/http-types.js';
import { WORLDBANK_RETRY_POLICY } from '../http/retry-policy.js';
import { parseJsonTolerant } from '../shared/json.js';
import { parseCount } from '../shared/text.js';
import type { WorldBankConfig } from './config.js';
import { procnoticesResponseSchema } from './notices-schema.js';

/**
 * Query filters, by upstream parameter name. The two the pipeline uses are
 * `project_ctry_name` (country partitions, focus splitting) and
 * `procurement_method_code` (subdividing a country past the offset cap).
 */
export type WorldBankFilters = Readonly<Record<string, string>>;

export interface NoticePage {
  readonly offset: number;
  readonly rows: number;
  /** Upstream's count of matching notices; null when it did not say. */
  readonly total: number | null;
  readonly records: readonly JsonObject[];
  /** Entries of `procnotices` that were not records at all. */
  readonly rejected: readonly RowIssue[];
}

export type NoticePageResult =
  | { readonly ok: true; readonly page: NoticePage }
  | { readonly ok: false; readonly offset: number; readonly error: UpstreamFailure };

export interface PageRequest {
  readonly offset: number;
  readonly rows: number;
  readonly filters?: WorldBankFilters;
  readonly signal?: AbortSignal;
}

/**
 * The World Bank procurement-notices search API. Deliberately dumb: it fetches
 * pages and hands back validated records; mapping lives in `notice-mapper`.
 */
export class WorldBankNoticesClient {
  private readonly http: HttpClient;

  constructor(
    private readonly config: WorldBankConfig,
    transport: TransportOptions = {},
  ) {
    this.http = new HttpClient({
      upstream: 'worldbank-notices',
      userAgent: config.userAgent,
      timeoutMs: config.timeoutMs,
      retry: WORLDBANK_RETRY_POLICY,
      maxResponseBytes: config.maxResponseBytes,
      headers: { accept: 'application/json' },
      ...transport,
    });
  }

  /** One page. Throws an `UpstreamFailure` when it cannot be fetched or read. */
  async fetchPage(request: PageRequest): Promise<NoticePage> {
    const url = new URL(this.config.noticesUrl);
    url.searchParams.set('format', 'json');
    url.searchParams.set('rows', String(request.rows));
    url.searchParams.set('os', String(request.offset));
    for (const [name, value] of Object.entries(request.filters ?? {})) {
      if (value.trim() !== '') {
        url.searchParams.set(name, value);
      }
    }
    const context = `offset ${request.offset}`;
    const response = await this.http.getText(url.href, { signal: request.signal });

    let body: JsonValue;
    try {
      body = parseJsonTolerant(response.text);
    } catch (caught) {
      throw new UpstreamParseError(
        'worldbank-notices',
        context,
        'invalid JSON body',
        url.href,
        ensureError(caught),
      );
    }
    const envelope = procnoticesResponseSchema.safeParse(body);
    if (!envelope.success) {
      throw new UpstreamParseError('worldbank-notices', context, envelope.error.message, url.href);
    }
    const { procnotices, total, error } = envelope.data;
    if (procnotices === undefined && error !== undefined) {
      throw new UpstreamParseError(
        'worldbank-notices',
        context,
        `upstream error: ${JSON.stringify(error).slice(0, 200)}`,
        url.href,
      );
    }

    const records: JsonObject[] = [];
    const rejected: RowIssue[] = [];
    (procnotices ?? []).forEach((entry, index) => {
      if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
        records.push(entry);
      } else {
        rejected.push({ ref: `row ${request.offset + index}`, reason: 'not a record' });
      }
    });
    return {
      offset: request.offset,
      rows: request.rows,
      total: parseCount(total),
      records,
      rejected,
    };
  }

  /**
   * Up to `maxPages` pages from `startOffset`. A page that cannot be fetched is
   * yielded as a failure and the walk moves on, so one bad page never aborts a
   * run. Stops early on an empty page, at upstream's total, or at the offset cap.
   */
  async *iteratePages(options: {
    readonly maxPages: number;
    readonly rows: number;
    readonly startOffset?: number;
    readonly filters?: WorldBankFilters;
    readonly signal?: AbortSignal;
  }): AsyncGenerator<NoticePageResult> {
    let offset = options.startOffset ?? 0;
    for (let index = 0; index < options.maxPages; index += 1) {
      if (offset > this.config.maxOffset) {
        return;
      }
      let page: NoticePage;
      try {
        page = await this.fetchPage({ ...options, offset });
      } catch (caught) {
        yield { ok: false, offset, error: expectUpstreamFailure(ensureError(caught)) };
        offset += options.rows;
        continue;
      }
      yield { ok: true, page };
      if (page.records.length === 0 && page.rejected.length === 0) {
        return;
      }
      offset += options.rows;
      if (page.total !== null && offset >= page.total) {
        return;
      }
    }
  }
}
