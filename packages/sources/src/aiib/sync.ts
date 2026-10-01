import { ensureError } from '@pintell/contracts';

import { expectUpstreamFailure } from '../errors.js';
import { PLAIN_COUNTRY_CONTEXT } from '../shared/text.js';
import type { CountryContext, NoticeBatch, SourceNotice } from '../types.js';
import type { AiibClient, AiibListingResponse } from './client.js';
import type { AiibConfig } from './config.js';
import { aiibRowId, mapAiibNotice } from './mapper.js';

export interface AiibFeedState {
  readonly etag: string | undefined;
  readonly lastModified: string | undefined;
  readonly rows: number;
}

export interface AiibWalkOptions {
  readonly client: Pick<AiibClient, 'fetchListing'>;
  readonly config: Pick<AiibConfig, 'batchSize'>;
  readonly state: AiibFeedState;
  readonly countries?: CountryContext;
  readonly signal?: AbortSignal;
}

export interface AiibWalkResult {
  readonly modified: boolean;
  readonly rows: number;
  readonly etag: string | undefined;
  readonly lastModified: string | undefined;
}

/** Reads and maps AIIB's entire static register; an ETag match yields no body or writes. */
export async function* walkAiibNotices(
  options: AiibWalkOptions,
): AsyncGenerator<NoticeBatch, AiibWalkResult> {
  let listing: AiibListingResponse;
  try {
    listing = await options.client.fetchListing(options.state, options.signal);
  } catch (caught) {
    throw expectUpstreamFailure(ensureError(caught));
  }
  if (listing.status === 'not_modified') {
    return {
      modified: false,
      rows: options.state.rows,
      etag: listing.etag ?? options.state.etag,
      lastModified: listing.lastModified ?? options.state.lastModified,
    };
  }
  const state: AiibFeedState = {
    etag: listing.etag ?? undefined,
    lastModified: listing.lastModified ?? undefined,
    rows: listing.rows.length,
  };
  const countries = options.countries ?? PLAIN_COUNTRY_CONTEXT;
  const seen = new Set<string>();
  let notices: SourceNotice[] = [];
  for (const row of listing.rows) {
    const mapped = mapAiibNotice(row, countries);
    // One upsert batch must not name an id twice; a verbatim repeat adds nothing.
    const id = seen.has(mapped.id) ? aiibRowId(row) : mapped.id;
    if (seen.has(id)) continue;
    seen.add(id);
    notices.push(id === mapped.id ? mapped : { ...mapped, id });
    if (notices.length === options.config.batchSize) {
      yield {
        notices,
        unchangedIds: [],
        countryCorrections: [],
        sectorCorrections: [],
        projects: [],
      };
      notices = [];
    }
  }
  if (notices.length > 0) {
    yield {
      notices,
      unchangedIds: [],
      countryCorrections: [],
      sectorCorrections: [],
      projects: [],
    };
  }
  return { modified: true, rows: state.rows, etag: state.etag, lastModified: state.lastModified };
}
