import { HttpClient } from '../http/http-client.js';
import { WORLDBANK_RETRY_POLICY } from '../http/retry-policy.js';
import type { TransportOptions } from '../http/http-types.js';
import type { AiibConfig } from './config.js';
import { type AiibRow, parseAiibListing } from './listing-parser.js';

export type AiibListingResponse =
  | {
      readonly status: 'not_modified';
      readonly etag: string | null;
      readonly lastModified: string | null;
    }
  | {
      readonly status: 'modified';
      readonly etag: string | null;
      readonly lastModified: string | null;
      readonly rows: readonly AiibRow[];
    };

export interface AiibRevalidation {
  readonly etag?: string;
  readonly lastModified?: string;
}

/** Reads AIIB's one static listing file, revalidating it with its ETag when available. */
export class AiibClient {
  private readonly http: HttpClient;

  constructor(
    private readonly config: AiibConfig,
    transport: TransportOptions = {},
  ) {
    this.http = new HttpClient({
      upstream: 'aiib',
      userAgent: config.userAgent,
      timeoutMs: config.timeoutMs,
      retry: WORLDBANK_RETRY_POLICY,
      maxResponseBytes: config.maxResponseBytes,
      headers: { accept: 'application/javascript,text/javascript;q=0.9,*/*;q=0.1' },
      ...transport,
    });
  }

  async fetchListing(
    revalidation: AiibRevalidation = {},
    signal?: AbortSignal,
  ): Promise<AiibListingResponse> {
    // AIIB's gzip ETag does not consistently match conditional GET requests;
    // its Last-Modified validator does. Prefer that validator, retaining ETag
    // as the standards-compliant fallback when a future response lacks it.
    const headers: Readonly<Record<string, string>> | undefined =
      revalidation.lastModified === undefined
        ? revalidation.etag === undefined
          ? undefined
          : { 'if-none-match': revalidation.etag }
        : { 'if-modified-since': revalidation.lastModified };
    const response = await this.http.getText(this.config.listUrl, {
      ...(headers === undefined ? {} : { headers }),
      acceptStatus: [304],
      signal,
    });
    const responseEtag = response.etag ?? null;
    const lastModified = response.lastModified ?? null;
    if (response.status === 304) {
      return { status: 'not_modified', etag: responseEtag, lastModified };
    }
    return {
      status: 'modified',
      etag: responseEtag,
      lastModified,
      rows: parseAiibListing(response.text, response.url),
    };
  }
}
