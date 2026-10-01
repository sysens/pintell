import {
  API_ROUTES,
  consoleExpertListResponseSchema,
  consoleExpertSchema,
  deleteExpertCategoryResponseSchema,
  expertCategoryListResponseSchema,
  expertCategorySchema,
  expertMatchResponseSchema,
  expertPhotoUploadTicketSchema,
  getOrCreateTermResponseSchema,
  termListResponseSchema,
  type ConsoleExpert,
  type ConsoleExpertListResponse,
  type createExpertCategoryBodySchema,
  type DeleteExpertCategoryResponse,
  type ExpertCategory,
  type ExpertCategoryListResponse,
  type expertInputSchema,
  type expertListQuerySchema,
  type expertMatchQuerySchema,
  type ExpertMatchResponse,
  type expertPhotoUploadBodySchema,
  type ExpertPhotoUploadTicket,
  type getOrCreateTermBodySchema,
  type GetOrCreateTermResponse,
  type termListQuerySchema,
  type TermKind,
  type TermListResponse,
  type updateExpertCategoryBodySchema,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../../transport.js';
import type { BodyOf, QueryOf } from '../../types.js';

export type ConsoleExpertListParams = QueryOf<typeof expertListQuerySchema>;
export type SaveExpertInput = BodyOf<typeof expertInputSchema>;
export type ExpertPhotoUploadInput = BodyOf<typeof expertPhotoUploadBodySchema>;
export type ExpertMatchParams = QueryOf<typeof expertMatchQuerySchema>;
export type CreateExpertCategoryInput = BodyOf<typeof createExpertCategoryBodySchema>;
export type UpdateExpertCategoryInput = BodyOf<typeof updateExpertCategoryBodySchema>;
export type TermListParams = QueryOf<typeof termListQuerySchema> & { kind: TermKind };
export type GetOrCreateTermInput = BodyOf<typeof getOrCreateTermBodySchema>;

const routes = API_ROUTES.console;

/** Curating the expert directory: profiles, categories and shared vocabularies. */
export function consoleExpertsApi(t: Transport) {
  return {
    experts: {
      list: (
        query: ConsoleExpertListParams = {},
        options?: CallOptions,
      ): Promise<ConsoleExpertListResponse> =>
        t.json(
          { method: 'GET', path: routes.experts.list, query, signal: options?.signal },
          consoleExpertListResponseSchema,
        ),
      get: (id: string, options?: CallOptions): Promise<ConsoleExpert> =>
        t.json(
          { method: 'GET', path: routes.experts.detail(id), signal: options?.signal },
          consoleExpertSchema,
        ),
      create: (body: SaveExpertInput, options?: CallOptions): Promise<ConsoleExpert> =>
        t.json(
          { method: 'POST', path: routes.experts.list, body, signal: options?.signal },
          consoleExpertSchema,
        ),
      /** Full replace; send every field. */
      replace: (id: string, body: SaveExpertInput, options?: CallOptions): Promise<ConsoleExpert> =>
        t.json(
          { method: 'PUT', path: routes.experts.detail(id), body, signal: options?.signal },
          consoleExpertSchema,
        ),
      remove: (id: string, options?: CallOptions): Promise<void> =>
        t.empty({ method: 'DELETE', path: routes.experts.detail(id), signal: options?.signal }),
      photoUpload: (
        body: ExpertPhotoUploadInput,
        options?: CallOptions,
      ): Promise<ExpertPhotoUploadTicket> =>
        t.json(
          { method: 'POST', path: routes.experts.photoUpload, body, signal: options?.signal },
          expertPhotoUploadTicketSchema,
        ),
      /** Duplicate check by folded name and canonical LinkedIn URL. */
      match: (query: ExpertMatchParams, options?: CallOptions): Promise<ExpertMatchResponse> =>
        t.json(
          { method: 'GET', path: routes.experts.match, query, signal: options?.signal },
          expertMatchResponseSchema,
        ),
    },
    categories: {
      list: (options?: CallOptions): Promise<ExpertCategoryListResponse> =>
        t.json(
          { method: 'GET', path: routes.expertCategories.list, signal: options?.signal },
          expertCategoryListResponseSchema,
        ),
      create: (body: CreateExpertCategoryInput, options?: CallOptions): Promise<ExpertCategory> =>
        t.json(
          { method: 'POST', path: routes.expertCategories.list, body, signal: options?.signal },
          expertCategorySchema,
        ),
      update: (
        id: string,
        body: UpdateExpertCategoryInput,
        options?: CallOptions,
      ): Promise<ExpertCategory> =>
        t.json(
          {
            method: 'PATCH',
            path: routes.expertCategories.detail(id),
            body,
            signal: options?.signal,
          },
          expertCategorySchema,
        ),
      /** A category still in use is deactivated instead; the outcome says which. */
      remove: (id: string, options?: CallOptions): Promise<DeleteExpertCategoryResponse> =>
        t.json(
          { method: 'DELETE', path: routes.expertCategories.detail(id), signal: options?.signal },
          deleteExpertCategoryResponseSchema,
        ),
    },
    terms: {
      list: (query: TermListParams, options?: CallOptions): Promise<TermListResponse> =>
        t.json(
          { method: 'GET', path: routes.terms, query, signal: options?.signal },
          termListResponseSchema,
        ),
      getOrCreate: (
        body: GetOrCreateTermInput,
        options?: CallOptions,
      ): Promise<GetOrCreateTermResponse> =>
        t.json(
          { method: 'POST', path: routes.terms, body, signal: options?.signal },
          getOrCreateTermResponseSchema,
        ),
    },
  };
}

export type ConsoleExpertsApi = ReturnType<typeof consoleExpertsApi>;
