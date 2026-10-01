import {
  serializeQuery,
  type TenderFacetsParams,
  type TenderListParams,
} from '@pintell/api-client';
import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  countryGroupSchema,
  countrySchema,
  DEFAULT_PAGE_SIZE,
  filterMatchSchema,
  isoDateSchema,
  MAX_NOTICE_ID_FILTER,
  MAX_PAGE,
  noticeIdSchema,
  noticeSourceSchema,
  projectIdSchema,
  searchTextSchema,
  sectorSchema,
  tenderCategorySchema,
  tenderEligibilitySchema,
  tenderSortSchema,
  tenderStageSchema,
  tenderStatusSchema,
  tenderViewSchema,
  type TenderFilters,
} from '@pintell/contracts';
import { z } from 'zod';

import { routes } from '@/lib/routes';

import { listParam, orderedBound, singleParam, type SearchParamsInput } from './query-values';
import type { TenderQuery } from './tender-query';

export type { SearchParamsInput } from './query-values';
export { EMPTY_TENDER_QUERY, type TenderQuery } from './tender-query';

const upstreamNameSchema = z.string().trim().min(1).max(120);
const upstreamTextSchema = z.string().trim().min(2).max(120);
/** A notice language as upstream names it (`English`, `Spanish; Castilian`). */
const languageSchema = z.string().trim().min(2).max(60);
/** A contracting authority as the notice names its contact organisation. */
const authoritySchema = z.string().trim().min(2).max(300);
const flagSchema = z.enum(['true', 'false']).transform((flag) => flag === 'true');
const usdSchema = z.coerce.number().nonnegative().max(1e13);

/**
 * Keeps a state self-consistent. Consulting focus and bidder type only exist
 * on consulting notices, so they are kept only while the sector filter
 * includes consulting; a match mode only means something with values to
 * match. Every other filter, eligibility included, is left as it is.
 */
function withStateRules(query: TenderQuery): TenderQuery {
  const consulting = query.category.includes('consulting');
  return {
    ...query,
    subcategory: consulting ? query.subcategory : [],
    audience: consulting ? query.audience : undefined,
    countryMatch: query.country.length > 0 ? query.countryMatch : undefined,
    sectorMatch: query.sector.length > 0 ? query.sectorMatch : undefined,
  };
}

export interface ParsedTenderQuery {
  query: TenderQuery;
  /** The URL asked for a page past `MAX_PAGE`; the last reachable page is shown instead. */
  pageCapped: boolean;
}

/** Reads the list state from `searchParams`, keeping every valid part of a hand-edited URL. */
export function parseTenderQuery(params: SearchParamsInput): ParsedTenderQuery {
  const requestedPage = singleParam(params.page, z.coerce.number().int().min(1)) ?? 1;
  const deadlineFrom = singleParam(params.deadlineFrom, isoDateSchema);
  const publishedFrom = singleParam(params.publishedFrom, isoDateSchema);
  const amountMin = singleParam(params.projectAmountMin, usdSchema);
  const budgetMin = singleParam(params.budgetMin, usdSchema);
  const view = singleParam(params.view, tenderViewSchema);
  const query: TenderQuery = {
    view,
    q: singleParam(params.q, searchTextSchema),
    country: listParam(params.country, countrySchema),
    countryMatch: singleParam(params.countryMatch, filterMatchSchema),
    countryGroup: singleParam(params.countryGroup, countryGroupSchema),
    source: listParam(params.source, noticeSourceSchema),
    category: listParam(params.category, tenderCategorySchema),
    subcategory: listParam(params.subcategory, consultingSubcategorySchema),
    audience: singleParam(params.audience, consultingAudienceSchema),
    sector: listParam(params.sector, sectorSchema),
    sectorMatch: singleParam(params.sectorMatch, filterMatchSchema),
    noticeType: listParam(params.noticeType, upstreamNameSchema),
    procurementMethod: listParam(params.procurementMethod, upstreamNameSchema),
    stage: listParam(params.stage, tenderStageSchema),
    status: listParam(params.status, tenderStatusSchema),
    eligibility: singleParam(params.eligibility, tenderEligibilitySchema),
    language: listParam(params.language, languageSchema),
    authority: listParam(params.authority, authoritySchema),
    deadlineFrom,
    deadlineTo: orderedBound(deadlineFrom, singleParam(params.deadlineTo, isoDateSchema)),
    publishedFrom,
    publishedTo: orderedBound(publishedFrom, singleParam(params.publishedTo, isoDateSchema)),
    modifiedFrom: singleParam(params.modifiedFrom, isoDateSchema),
    budgetMin,
    budgetMax: orderedBound(budgetMin, singleParam(params.budgetMax, usdSchema)),
    projectId: singleParam(params.projectId, projectIdSchema),
    hasDocuments:
      singleParam(params.hasDocuments, z.literal('true')) === undefined ? undefined : true,
    focus: view === undefined && singleParam(params.focus, z.literal('false')) === undefined,
    noticeId: listParam(params.noticeId, noticeIdSchema).slice(0, MAX_NOTICE_ID_FILTER),
    countryContains: singleParam(params.countryContains, upstreamTextSchema),
    noticeStatus: singleParam(params.noticeStatus, upstreamTextSchema),
    hasDeadline: singleParam(params.hasDeadline, flagSchema),
    hasProject: singleParam(params.hasProject, flagSchema),
    projectTeamLead: singleParam(params.projectTeamLead, upstreamTextSchema),
    projectStatus: singleParam(params.projectStatus, upstreamTextSchema),
    projectAgency: singleParam(params.projectAgency, upstreamTextSchema),
    projectAmountMin: amountMin,
    projectAmountMax: orderedBound(amountMin, singleParam(params.projectAmountMax, usdSchema)),
    sort: singleParam(params.sort, tenderSortSchema),
    page: Math.min(requestedPage, MAX_PAGE),
  };
  return { query: withStateRules(query), pageCapped: requestedPage > MAX_PAGE };
}

/**
 * The filters as the URL writes them: the API's own names, except that the
 * default focus feed is left out and the archive is spelled `focus=false`. A
 * named view stands on its own (`view=forecasting`).
 */
function urlFilters(query: TenderQuery): TenderFacetsParams {
  const archive = !query.focus && query.view === undefined;
  return { ...toFacetParams(query), focus: archive ? false : undefined };
}

/** The query string for a list state (no leading `?`); page 1 and empty filters are left out. */
export function serializeTenderQuery(query: TenderQuery): string {
  return serializeQuery({
    ...urlFilters(query),
    sort: query.sort,
    page: query.page > 1 ? query.page : undefined,
  });
}

/**
 * The list for a stored filter set (a saved search). A set with neither
 * `focus` nor a view was saved from the archive, so it opens there rather
 * than in the feed.
 */
export function filtersHref(filters: TenderFilters): string {
  const archive = filters.focus !== true && filters.view === undefined;
  const search = serializeQuery({ ...filters, focus: archive ? false : undefined });
  return search === '' ? routes.tenders : `${routes.tenders}?${search}`;
}

/** Locale-free href of the list in a given state. */
export function tendersHref(query: TenderQuery): string {
  const search = serializeTenderQuery(query);
  return search === '' ? routes.tenders : `${routes.tenders}?${search}`;
}

/** A new state with one filter changed; every change returns to page 1. */
export function updateTenderQuery(query: TenderQuery, patch: Partial<TenderQuery>): TenderQuery {
  return withStateRules({ ...query, ...patch, page: patch.page ?? 1 });
}

/** True when any filter (not paging, sorting, the view or the feed/archive mode) is set. */
export function hasActiveFilters(query: TenderQuery): boolean {
  return serializeQuery({ ...toFacetParams(query), focus: undefined, view: undefined }) !== '';
}

/** `GET /v1/tenders` parameters for a list state. */
export function toListParams(query: TenderQuery): TenderListParams {
  return {
    ...toFacetParams(query),
    sort: query.sort,
    page: query.page,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}

/** `GET /v1/tenders/facets` parameters: the same filters, no paging or order. */
export function toFacetParams(query: TenderQuery): TenderFacetsParams {
  return {
    view: query.view,
    q: query.q,
    country: query.country,
    countryMatch: query.countryMatch,
    countryGroup: query.countryGroup,
    source: query.source,
    category: query.category,
    subcategory: query.subcategory,
    audience: query.audience,
    sector: query.sector,
    sectorMatch: query.sectorMatch,
    noticeType: query.noticeType,
    procurementMethod: query.procurementMethod,
    stage: query.stage,
    status: query.status,
    eligibility: query.eligibility,
    language: query.language,
    authority: query.authority,
    deadlineFrom: query.deadlineFrom,
    deadlineTo: query.deadlineTo,
    publishedFrom: query.publishedFrom,
    publishedTo: query.publishedTo,
    modifiedFrom: query.modifiedFrom,
    budgetMin: query.budgetMin,
    budgetMax: query.budgetMax,
    projectId: query.projectId,
    hasDocuments: query.hasDocuments,
    focus: query.focus ? true : undefined,
    noticeId: query.noticeId,
    countryContains: query.countryContains,
    noticeStatus: query.noticeStatus,
    hasDeadline: query.hasDeadline,
    hasProject: query.hasProject,
    projectTeamLead: query.projectTeamLead,
    projectStatus: query.projectStatus,
    projectAgency: query.projectAgency,
    projectAmountMin: query.projectAmountMin,
    projectAmountMax: query.projectAmountMax,
  };
}
