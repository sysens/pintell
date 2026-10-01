import {
  serializeQuery,
  type ExpertDirectoryFacetParams,
  type ExpertListParams,
} from '@pintell/api-client';
import {
  cefrLevelSchema,
  degreeSchema,
  expertDirectorySortSchema,
  idSchema,
  languageProficiencySchema,
  MAX_PAGE,
  searchTextSchema,
  slugSchema,
  type CefrLevel,
  type Degree,
  type ExpertDirectorySort,
  type ExpertFacet,
  type LanguageProficiency,
} from '@pintell/contracts';
import { z } from 'zod';

import { routes } from '@/lib/routes';

import type { SearchParamsInput } from '../tenders/filters';

/**
 * Facets that take several values. Several languages match anyone speaking
 * one of them (legacy); a level and proficiency then apply to that language.
 */
export const LIST_FACETS = [
  'role',
  'family',
  'category',
  'job',
  'skill',
  'language',
  'company',
  'region',
  'institution',
  'organization',
  'certificate',
  'issuer',
] as const satisfies readonly ExpertFacet[];
export type ListFacet = (typeof LIST_FACETS)[number];

/** Taxonomy facets take slugs; the others take vocabulary ids. */
const SLUG_FACETS: ReadonlySet<ListFacet> = new Set(['role', 'family']);

/** The directory state as the URL carries it; names match `GET /v1/experts`, so the mapping is one-to-one. */
export interface ExpertQuery {
  q?: string;
  lists: Readonly<Record<ListFacet, readonly string[]>>;
  degree?: Degree;
  languageLevel?: CefrLevel;
  proficiency?: LanguageProficiency;
  minExperienceYears?: number;
  sort?: ExpertDirectorySort;
  page: number;
}

export const EMPTY_LISTS: Readonly<Record<ListFacet, readonly string[]>> = {
  role: [],
  family: [],
  category: [],
  job: [],
  skill: [],
  language: [],
  company: [],
  region: [],
  institution: [],
  organization: [],
  certificate: [],
  issuer: [],
};

export const EMPTY_EXPERT_QUERY: ExpertQuery = { lists: EMPTY_LISTS, page: 1 };

/** Experience chips: minimum whole years. */
export const EXPERIENCE_STEPS = [3, 5, 10, 15, 20] as const;

function values(raw: string | string[] | undefined): string[] {
  return raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
}

function single<T>(raw: string | string[] | undefined, schema: z.ZodType<T>): T | undefined {
  const parsed = schema.safeParse(values(raw)[0]);
  return parsed.success ? parsed.data : undefined;
}

function list(raw: string | string[] | undefined, facet: ListFacet): string[] {
  const schema = SLUG_FACETS.has(facet) ? slugSchema : idSchema;
  const kept: string[] = [];
  for (const value of values(raw)) {
    if (schema.safeParse(value).success && !kept.includes(value)) {
      kept.push(value);
    }
  }
  return kept.slice(0, 50);
}

/** Reads the directory state from `searchParams`, keeping every valid part of a hand-edited URL. */
export function parseExpertQuery(params: SearchParamsInput): ExpertQuery {
  const lists: Record<ListFacet, string[]> = {
    role: list(params.role, 'role'),
    family: list(params.family, 'family'),
    category: list(params.category, 'category'),
    job: list(params.job, 'job'),
    skill: list(params.skill, 'skill'),
    language: list(params.language, 'language').slice(0, 10),
    company: list(params.company, 'company'),
    region: list(params.region, 'region'),
    institution: list(params.institution, 'institution'),
    organization: list(params.organization, 'organization'),
    certificate: list(params.certificate, 'certificate'),
    issuer: list(params.issuer, 'issuer'),
  };
  const spoken = lists.language.length > 0;
  const page = single(params.page, z.coerce.number().int().min(1)) ?? 1;
  return {
    q: single(params.q, searchTextSchema),
    lists,
    degree: single(params.degree, degreeSchema),
    // A level or proficiency only means something for a chosen language.
    languageLevel: spoken ? single(params.languageLevel, cefrLevelSchema) : undefined,
    proficiency: spoken ? single(params.proficiency, languageProficiencySchema) : undefined,
    minExperienceYears: single(params.minExperienceYears, z.coerce.number().int().min(0).max(60)),
    sort: single(params.sort, expertDirectorySortSchema),
    page: Math.min(page, MAX_PAGE),
  };
}

/** `GET /v1/experts/facets/:facet` parameters: every active filter. */
export function toFacetParams(query: ExpertQuery): ExpertDirectoryFacetParams {
  const { lists } = query;
  return {
    q: query.q,
    role: [...lists.role],
    family: [...lists.family],
    category: [...lists.category],
    job: [...lists.job],
    skill: [...lists.skill],
    language: [...lists.language],
    company: [...lists.company],
    region: [...lists.region],
    institution: [...lists.institution],
    organization: [...lists.organization],
    certificate: [...lists.certificate],
    issuer: [...lists.issuer],
    degree: query.degree,
    languageLevel: query.languageLevel,
    proficiency: query.proficiency,
    minExperienceYears: query.minExperienceYears,
  };
}

/**
 * A facet's listed values with the chosen ones it no longer lists pinned first
 * (nobody matches them under the other filters, or they fall past the list's
 * end), so every choice stays visible and can be cleared where it was made.
 */
export function pinChosen<Item extends { readonly value: string }>(
  listed: readonly Item[],
  chosen: readonly Item[],
): Item[] {
  const shown = new Set(listed.map((item) => item.value));
  return [...chosen.filter((item) => !shown.has(item.value)), ...listed];
}

export function toListParams(query: ExpertQuery): ExpertListParams {
  return { ...toFacetParams(query), sort: query.sort, page: query.page, pageSize: 20 };
}

/** The query string for a state (no leading `?`); page 1 and empty filters are left out. */
export function serializeExpertQuery(query: ExpertQuery): string {
  return serializeQuery({
    ...toFacetParams(query),
    sort: query.sort,
    page: query.page > 1 ? query.page : undefined,
  });
}

export function expertsHref(query: ExpertQuery): string {
  const search = serializeExpertQuery(query);
  return search === '' ? routes.experts : `${routes.experts}?${search}`;
}

/** A new state with a change applied; every change but paging returns to page 1. */
export function updateExpertQuery(query: ExpertQuery, patch: Partial<ExpertQuery>): ExpertQuery {
  const next = { ...query, ...patch, page: patch.page ?? 1 };
  return next.lists.language.length === 0
    ? { ...next, languageLevel: undefined, proficiency: undefined }
    : next;
}

/**
 * The state with one value of a list facet switched: added when absent,
 * removed when present (a tag on a card is its own on/off switch).
 */
export function toggleExpertValue(
  query: ExpertQuery,
  facet: ListFacet,
  value: string,
): ExpertQuery {
  const current = query.lists[facet];
  const next = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
  return updateExpertQuery(query, { lists: { ...query.lists, [facet]: next } });
}

export function hasExpertFilters(query: ExpertQuery): boolean {
  return serializeQuery(toFacetParams(query)) !== '';
}
