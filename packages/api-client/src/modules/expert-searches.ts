import {
  API_ROUTES,
  expertSearchDetailSchema,
  expertSearchListSchema,
  expertSearchSchema,
  expertSearchTicketSchema,
  type createExpertSearchBodySchema,
  type ExpertSearch,
  type ExpertSearchDetail,
  type ExpertSearchList,
  type ExpertSearchTicket,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf } from '../types.js';

export type CreateExpertSearchInput = BodyOf<typeof createExpertSearchBodySchema>;

/**
 * The organization's expert searches: a tender document it holds (an REOI, a
 * Request for Proposals, Terms of Reference) is read for the positions it
 * asks for, and each position is answered with the directory experts who fit.
 * An upload is three steps, as for tender documents: `create` returns a
 * presigned PUT, the browser sends the bytes straight to storage with exactly
 * the ticket's headers, then `complete` queues the reading. Poll `get` until
 * `state` is `ready` or `failed`.
 */
export function expertSearchesApi(t: Transport) {
  return {
    /** Newest first. */
    list: (options?: CallOptions): Promise<ExpertSearchList> =>
      t.json(
        { method: 'GET', path: API_ROUTES.organization.expertSearches, signal: options?.signal },
        expertSearchListSchema,
      ),
    create: (body: CreateExpertSearchInput, options?: CallOptions): Promise<ExpertSearchTicket> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.organization.expertSearches,
          body,
          signal: options?.signal,
        },
        expertSearchTicketSchema,
      ),
    complete: (searchId: string, options?: CallOptions): Promise<ExpertSearch> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.organization.expertSearchComplete(searchId),
          signal: options?.signal,
        },
        expertSearchSchema,
      ),
    /** The positions read and the experts matched to each; empty until `ready`. */
    get: (searchId: string, options?: CallOptions): Promise<ExpertSearchDetail> =>
      t.json(
        {
          method: 'GET',
          path: API_ROUTES.organization.expertSearch(searchId),
          signal: options?.signal,
        },
        expertSearchDetailSchema,
      ),
  };
}

export type ExpertSearchesApi = ReturnType<typeof expertSearchesApi>;
