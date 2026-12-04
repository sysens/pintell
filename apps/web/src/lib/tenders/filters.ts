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
  radarLevelFilterSchema,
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

import {
  flagSchema,
  keyword,
  orderedRange,
  ParamReader,
  singleParam,
  type SearchParamsInput,
} from './query-values';
import type { TenderQuery } from './tender-query';

export type { SearchParamsInput } from './query-values';
export { EMPTY_TENDER_QUERY, type TenderQuery } from './tender-query';

const upstreamNameSchema = z.string().trim().min(1).max(120);
const upstreamTextSchema = z.string().trim().min(2).max(120);
/** A notice language as upstream names it (`English`, `Spanish; Castilian`). */
const languageSchema = z.string().trim().min(2).max(60);
/** A contracting authority as the notice names its contact organisation. */
const authoritySchema = z.string().trim().min(2).max(300);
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
  /** Parameters whose value was not understood and was left out, as the URL names them. */
  ignored: string[];
}

/**
 * Reads the list state from `searchParams`, keeping every valid part of a
 * hand-edited URL and naming the parts it could not read (`ignored`). Keywords
 * are read in any letter case and a reversed range the right way round.
 */
export function parseTenderQuery(params: SearchParamsInput): ParsedTenderQuery {
  const read = new ParamReader(params);
  const date = (name: string) => read.single(name, isoDateSchema);
  const usd = (name: string) => read.single(name, usdSchema);
  const text = (name: string) => read.single(name, upstreamTextSchema);
  const requestedPage = singleParam(params.page, z.coerce.number().int().min(1)) ?? 1;
  const [deadlineFrom, deadlineTo] = orderedRange(date('deadlineFrom'), date('deadlineTo'));
  const [publishedFrom, publishedTo] = orderedRange(date('publishedFrom'), date('publishedTo'));
  const [budgetMin, budgetMax] = orderedRange(usd('budgetMin'), usd('budgetMax'));
  const [projectAmountMin, projectAmountMax] = orderedRange(
    usd('projectAmountMin'),
    usd('projectAmountMax'),
  );
  const view = read.single('view', keyword(tenderViewSchema));
  const query: TenderQuery = {
    view,
    q: read.single('q', searchTextSchema),
    country: read.list('country', countrySchema),
    countryMatch: read.single('countryMatch', keyword(filterMatchSchema)),
    countryGroup: read.single('countryGroup', countryGroupSchema),
    source: read.list('source', keyword(noticeSourceSchema)),
    category: read.list('category', keyword(tenderCategorySchema)),
    subcategory: read.list('subcategory', keyword(consultingSubcategorySchema)),
    audience: read.single('audience', keyword(consultingAudienceSchema)),
    sector: read.list('sector', keyword(sectorSchema)),
    sectorMatch: read.single('sectorMatch', keyword(filterMatchSchema)),
    noticeType: read.list('noticeType', upstreamNameSchema),
    procurementMethod: read.list('procurementMethod', upstreamNameSchema),
    stage: read.list('stage', keyword(tenderStageSchema)),
    status: read.list('status', keyword(tenderStatusSchema)),
    eligibility: read.single('eligibility', keyword(tenderEligibilitySchema)),
    radar: read.single('radar', keyword(radarLevelFilterSchema)),
    language: read.list('language', languageSchema),
    authority: read.list('authority', authoritySchema),
    deadlineFrom,
    deadlineTo,
    publishedFrom,
    publishedTo,
    modifiedFrom: date('modifiedFrom'),
    budgetMin,
    budgetMax,
    projectId: read.single('projectId', projectIdSchema),
    hasDocuments: read.single('hasDocuments', flagSchema) === true ? true : undefined,
    focus: view === undefined && singleParam(params.focus, z.literal('false')) === undefined,
    noticeId: read.list('noticeId', noticeIdSchema).slice(0, MAX_NOTICE_ID_FILTER),
    countryContains: text('countryContains'),
    noticeStatus: text('noticeStatus'),
    hasDeadline: read.single('hasDeadline', flagSchema),
    hasProject: read.single('hasProject', flagSchema),
    projectTeamLead: text('projectTeamLead'),
    projectStatus: text('projectStatus'),
    projectAgency: text('projectAgency'),
    projectAmountMin,
    projectAmountMax,
    sort: read.single('sort', keyword(tenderSortSchema)),
    page: Math.min(requestedPage, MAX_PAGE),
  };
  return {
    query: withStateRules(query),
    pageCapped: requestedPage > MAX_PAGE,
    ignored: read.ignored,
  };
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
    ...apiFilters(query),
    sort: query.sort,
    page: query.page,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}

/**
 * The filters as the API and a saved search take them. There is no focus
 * region any more (user, 2026-12-04): the list is every country's, and the
 * state the page opens in (`focus`) asks for open tenders only, until the
 * status filter says otherwise.
 */
export function apiFilters(query: TenderQuery): TenderFacetsParams {
  return {
    ...toFacetParams(query),
    focus: undefined,
    stage: query.focus && query.stage.length === 0 ? ['open'] : query.stage,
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
    radar: query.radar,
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
