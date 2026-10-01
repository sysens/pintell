import type { ConsoleExpertListParams, ExpertFacetQueryParams } from '@pintell/api-client';
import {
  CEFR_LEVELS,
  DEGREES,
  EXPERT_SORTS,
  idSchema,
  LANGUAGE_PROFICIENCIES,
  slugSchema,
  type ExpertFacet,
} from '@pintell/contracts';

import { joinList, schemaListParam, schemaParam } from '@/lib/url-state/list-params';
import {
  enumParam,
  intParam,
  pageParam,
  textParam,
  type ParamPatch,
  type ParamValues,
} from '@/lib/url-state/params';

/**
 * The directory's URL uses the API's filter names, so a link from another screen (the
 * vocabulary browser, a category row) is the list query itself. Taxonomy filters hold
 * slugs or category ids, vocabulary filters term ids; lists are comma-separated.
 */
export const DIRECTORY_PARAMS = {
  q: textParam,
  family: schemaListParam(slugSchema),
  role: schemaListParam(slugSchema),
  category: schemaListParam(idSchema),
  job: schemaListParam(idSchema),
  skill: schemaListParam(idSchema),
  company: schemaListParam(idSchema),
  region: schemaListParam(idSchema),
  institution: schemaListParam(idSchema),
  organization: schemaListParam(idSchema),
  certificate: schemaListParam(idSchema),
  issuer: schemaListParam(idSchema),
  language: schemaParam(idSchema),
  degree: enumParam(DEGREES),
  languageLevel: enumParam(CEFR_LEVELS),
  proficiency: enumParam(LANGUAGE_PROFICIENCIES),
  minExperienceYears: intParam(1, 60),
  sort: enumParam(EXPERT_SORTS),
  page: pageParam,
};

export type DirectoryParams = ParamValues<typeof DIRECTORY_PARAMS>;
export type DirectoryPatch = ParamPatch<typeof DIRECTORY_PARAMS>;

/** Filters holding several values; an expert matching any of them passes. */
export const LIST_FILTERS = [
  'family',
  'role',
  'category',
  'job',
  'skill',
  'company',
  'region',
  'institution',
  'organization',
  'certificate',
  'issuer',
] as const satisfies readonly ExpertFacet[];
export type ListFilter = (typeof LIST_FILTERS)[number];

/** Facets picked by typing: term ids from the shared vocabularies. */
export type VocabularyFacet = Exclude<ExpertFacet, 'family' | 'role' | 'category'>;

const SINGLE_FILTERS = [
  'language',
  'degree',
  'languageLevel',
  'proficiency',
  'minExperienceYears',
] as const;

/** Year thresholds tenders commonly ask for (legacy directory). */
export const EXPERIENCE_THRESHOLDS = [3, 5, 7, 10, 15, 20] as const;

/** Values offered by a facet request: enough for a type-ahead list without paging. */
export const FACET_LIMIT = 30;

/** The directory filters of the list query; page and sort are added by `toListQuery`. */
export type DirectoryFilters = Omit<ConsoleExpertListParams, 'page' | 'pageSize' | 'sort'>;

export function selectedValues(params: DirectoryParams, filter: ListFilter): string[] {
  return DIRECTORY_PARAMS[filter].split(params[filter]);
}

/** The URL change that sets one list filter; an empty selection removes the parameter. */
export function listPatch(filter: ListFilter, values: readonly string[]): DirectoryPatch {
  const patch: DirectoryPatch = {};
  patch[filter] = joinList(values);
  return patch;
}

/** The filters the URL describes, typed as the API takes them. */
export function toFilters(params: DirectoryParams): DirectoryFilters {
  const filters: DirectoryFilters = {
    q: params.q,
    language: params.language,
    degree: params.degree,
    languageLevel: params.languageLevel,
    proficiency: params.proficiency,
    minExperienceYears: params.minExperienceYears,
  };
  for (const filter of LIST_FILTERS) {
    const values = selectedValues(params, filter);
    if (values.length > 0) {
      filters[filter] = values;
    }
  }
  return filters;
}

export function toListQuery(params: DirectoryParams): ConsoleExpertListParams {
  return { ...toFilters(params), sort: params.sort ?? 'name', page: params.page ?? 1 };
}

/**
 * The query counting one facet's values. Its own filter is left out: the counts answer
 * "how many experts would this value leave under the other filters", and a selection in
 * the same facet must not refetch it.
 */
export function toFacetQuery(
  filters: DirectoryFilters,
  facet: ExpertFacet,
  contains?: string,
  limit: number = FACET_LIMIT,
): ExpertFacetQueryParams {
  const query: ExpertFacetQueryParams = { ...filters, limit };
  query[facet] = undefined;
  if (contains !== undefined) {
    query.contains = contains;
  }
  return query;
}

/** Selected values across the filter panel (the search box and sort are not filters). */
export function countActiveFilters(params: DirectoryParams): number {
  let count = 0;
  for (const filter of LIST_FILTERS) {
    count += selectedValues(params, filter).length;
  }
  for (const filter of SINGLE_FILTERS) {
    if (params[filter] !== undefined) {
      count += 1;
    }
  }
  return count;
}

/** Removes every filter and the search; the sort order stays. */
export const CLEAR_FILTERS: DirectoryPatch = {
  q: undefined,
  family: undefined,
  role: undefined,
  category: undefined,
  job: undefined,
  skill: undefined,
  company: undefined,
  region: undefined,
  institution: undefined,
  organization: undefined,
  certificate: undefined,
  issuer: undefined,
  language: undefined,
  degree: undefined,
  languageLevel: undefined,
  proficiency: undefined,
  minExperienceYears: undefined,
};
