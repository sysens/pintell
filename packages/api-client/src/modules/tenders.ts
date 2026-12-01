import {
  API_ROUTES,
  awardListResponseSchema,
  companyDetailSchema,
  companyRadarSchema,
  companyListResponseSchema,
  partnersResponseSchema,
  projectRadarResponseSchema,
  projectResponseSchema,
  similarAwardsResponseSchema,
  tenderRadarResponseSchema,
  type TenderRadarResponse,
  teamLeadDetailSchema,
  teamLeadListResponseSchema,
  tenderAuthoritiesSchema,
  tenderDetailSchema,
  tenderDocumentsSchema,
  tenderExpertsSchema,
  tenderFacetsSchema,
  tenderListResponseSchema,
  tenderStatsSchema,
  type AwardListResponse,
  type awardListQuerySchema,
  type CompanyDetail,
  type CompanyRadar,
  type companyDetailQuerySchema,
  type CompanyListResponse,
  type companyListQuerySchema,
  type partnersQuerySchema,
  type PartnersResponse,
  type ProjectRadarResponse,
  type ProjectResponse,
  type similarAwardsQuerySchema,
  type SimilarAwardsResponse,
  type TeamLeadDetail,
  type teamLeadListQuerySchema,
  type TeamLeadListResponse,
  type TenderAuthorities,
  type tenderAuthoritiesQuerySchema,
  type TenderDetail,
  type TenderDocuments,
  type TenderExperts,
  type TenderFacets,
  type tenderFacetsQuerySchema,
  type tenderListQuerySchema,
  type TenderListResponse,
  type TenderStats,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../transport.js';
import type { QueryOf } from '../types.js';

export type TenderListParams = QueryOf<typeof tenderListQuerySchema>;
export type TenderFacetsParams = QueryOf<typeof tenderFacetsQuerySchema>;
export type TenderAuthoritiesParams = QueryOf<typeof tenderAuthoritiesQuerySchema>;
export type SimilarAwardsParams = QueryOf<typeof similarAwardsQuerySchema>;
export type PartnersParams = QueryOf<typeof partnersQuerySchema>;
export type AwardListParams = QueryOf<typeof awardListQuerySchema>;
export type CompanyListParams = QueryOf<typeof companyListQuerySchema>;
export type CompanyDetailParams = QueryOf<typeof companyDetailQuerySchema>;
export type TeamLeadListParams = QueryOf<typeof teamLeadListQuerySchema>;

/** Public tender data plus the member-only panels of the tender page. */
export function tendersApi(t: Transport) {
  return {
    list: (query: TenderListParams = {}, options?: CallOptions): Promise<TenderListResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.list, query, signal: options?.signal },
        tenderListResponseSchema,
      ),
    facets: (query: TenderFacetsParams = {}, options?: CallOptions): Promise<TenderFacets> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.facets, query, signal: options?.signal },
        tenderFacetsSchema,
      ),
    /** Contracting authorities whose name contains `q`, most notices first. */
    authorities: (
      query: TenderAuthoritiesParams = {},
      options?: CallOptions,
    ): Promise<TenderAuthorities> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.authorities, query, signal: options?.signal },
        tenderAuthoritiesSchema,
      ),
    stats: (options?: CallOptions): Promise<TenderStats> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.stats, signal: options?.signal },
        tenderStatsSchema,
      ),
    /** Branch on `access` before reading member-only fields. */
    get: (id: string, options?: CallOptions): Promise<TenderDetail> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.detail(id), signal: options?.signal },
        tenderDetailSchema,
      ),
    documents: (id: string, options?: CallOptions): Promise<TenderDocuments> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.documents(id), signal: options?.signal },
        tenderDocumentsSchema,
      ),
    similarAwards: (
      id: string,
      query: SimilarAwardsParams = {},
      options?: CallOptions,
    ): Promise<SimilarAwardsResponse> =>
      t.json(
        {
          method: 'GET',
          path: API_ROUTES.tenders.similarAwards(id),
          query,
          signal: options?.signal,
        },
        similarAwardsResponseSchema,
      ),
    radar: (id: string, options?: CallOptions): Promise<TenderRadarResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.radar(id), signal: options?.signal },
        tenderRadarResponseSchema,
      ),
    experts: (id: string, options?: CallOptions): Promise<TenderExperts> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.experts(id), signal: options?.signal },
        tenderExpertsSchema,
      ),
    partners: (
      id: string,
      query: PartnersParams = {},
      options?: CallOptions,
    ): Promise<PartnersResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.partners(id), query, signal: options?.signal },
        partnersResponseSchema,
      ),
  };
}

/** Finished contracts, the competitor roster, Bank team leads and projects. */
export function marketApi(t: Transport) {
  return {
    awards: {
      list: (query: AwardListParams = {}, options?: CallOptions): Promise<AwardListResponse> =>
        t.json(
          { method: 'GET', path: API_ROUTES.awards.list, query, signal: options?.signal },
          awardListResponseSchema,
        ),
    },
    companies: {
      list: (query: CompanyListParams = {}, options?: CallOptions): Promise<CompanyListResponse> =>
        t.json(
          { method: 'GET', path: API_ROUTES.companies.list, query, signal: options?.signal },
          companyListResponseSchema,
        ),
      get: (
        slug: string,
        query: CompanyDetailParams = {},
        options?: CallOptions,
      ): Promise<CompanyDetail> =>
        t.json(
          {
            method: 'GET',
            path: API_ROUTES.companies.detail(slug),
            query,
            signal: options?.signal,
          },
          companyDetailSchema,
        ),
      /** The company against the debarment list and its flagged awards (docs/RADAR.md). */
      radar: (slug: string, options?: CallOptions): Promise<CompanyRadar> =>
        t.json(
          { method: 'GET', path: API_ROUTES.companies.radar(slug), signal: options?.signal },
          companyRadarSchema,
        ),
    },
    teamLeads: {
      list: (
        query: TeamLeadListParams = {},
        options?: CallOptions,
      ): Promise<TeamLeadListResponse> =>
        t.json(
          { method: 'GET', path: API_ROUTES.teamLeads.list, query, signal: options?.signal },
          teamLeadListResponseSchema,
        ),
      get: (slug: string, options?: CallOptions): Promise<TeamLeadDetail> =>
        t.json(
          { method: 'GET', path: API_ROUTES.teamLeads.detail(slug), signal: options?.signal },
          teamLeadDetailSchema,
        ),
    },
    projects: {
      /** `state: pending` means the mirror was queued; poll again shortly. */
      get: (id: string, options?: CallOptions): Promise<ProjectResponse> =>
        t.json(
          { method: 'GET', path: API_ROUTES.projects.detail(id), signal: options?.signal },
          projectResponseSchema,
        ),
      /** The buyer's record and the project's health (docs/RADAR.md). */
      radar: (id: string, options?: CallOptions): Promise<ProjectRadarResponse> =>
        t.json(
          { method: 'GET', path: API_ROUTES.projects.radar(id), signal: options?.signal },
          projectRadarResponseSchema,
        ),
    },
  };
}

export type TendersApi = ReturnType<typeof tendersApi>;
export type MarketApi = ReturnType<typeof marketApi>;
