import {
  serializeQuery,
  type AwardListParams,
  type CompanyListParams,
  type TeamLeadListParams,
} from '@pintell/api-client';
import {
  bidderRoleSchema,
  companySortSchema,
  consultingSubcategorySchema,
  countrySchema,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE,
  searchTextSchema,
  tenderCategorySchema,
  type BidderRole,
  type CompanySort,
  type ConsultingSubcategory,
  type TenderCategory,
} from '@pintell/contracts';
import { z } from 'zod';

import { routes } from '@/lib/routes';
import type { SearchParamsInput } from '@/lib/tenders/filters';

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

function field<T>(raw: string | string[] | undefined, schema: z.ZodType<T>): T | undefined {
  const value = first(raw);
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  const result = schema.safeParse(value);
  return result.success ? result.data : undefined;
}

function page(raw: string | string[] | undefined): number {
  return Math.min(field(raw, z.coerce.number().int().min(1)) ?? 1, MAX_PAGE);
}

function href(path: string, params: Readonly<Record<string, string | number | undefined>>): string {
  const search = serializeQuery(params);
  return search === '' ? path : `${path}?${search}`;
}

/** The awards feed state as its URL carries it (`?q=&country=&category=&role=&page=`). */
export interface AwardQuery {
  q?: string;
  country?: string;
  category?: TenderCategory;
  subcategory?: ConsultingSubcategory;
  role?: BidderRole;
  page: number;
}

export function parseAwardQuery(params: SearchParamsInput): AwardQuery {
  const category = field(params.category, tenderCategorySchema);
  return {
    q: field(params.q, searchTextSchema),
    country: field(params.country, countrySchema),
    category,
    // A consulting focus only exists within consulting.
    subcategory:
      category === 'consulting'
        ? field(params.subcategory, consultingSubcategorySchema)
        : undefined,
    role: field(params.role, bidderRoleSchema),
    page: page(params.page),
  };
}

export function awardsHref(query: AwardQuery): string {
  return href(routes.awards, {
    q: query.q,
    country: query.country,
    category: query.category,
    subcategory: query.subcategory,
    role: query.role,
    page: query.page > 1 ? query.page : undefined,
  });
}

export function toAwardParams(query: AwardQuery): AwardListParams {
  return { ...query, pageSize: DEFAULT_PAGE_SIZE };
}

/** The companies roster state (`?q=&country=&category=&sort=&page=`); `wins` is the default order. */
export interface CompanyQuery {
  q?: string;
  country?: string;
  category?: TenderCategory;
  sort: CompanySort;
  page: number;
}

export function parseCompanyQuery(params: SearchParamsInput): CompanyQuery {
  return {
    q: field(params.q, searchTextSchema),
    country: field(params.country, countrySchema),
    category: field(params.category, tenderCategorySchema),
    sort: field(params.sort, companySortSchema) ?? 'wins',
    page: page(params.page),
  };
}

export function companiesHref(query: CompanyQuery): string {
  return href(routes.companies, {
    q: query.q,
    country: query.country,
    category: query.category,
    sort: query.sort === 'wins' ? undefined : query.sort,
    page: query.page > 1 ? query.page : undefined,
  });
}

export function toCompanyParams(query: CompanyQuery): CompanyListParams {
  return { ...query, pageSize: DEFAULT_PAGE_SIZE };
}

/** A company's award list filtered by role (`?role=&page=`). */
export interface CompanyAwardsQuery {
  role?: BidderRole;
  page: number;
}

export function parseCompanyAwardsQuery(params: SearchParamsInput): CompanyAwardsQuery {
  return { role: field(params.role, bidderRoleSchema), page: page(params.page) };
}

export function companyHref(slug: string, query: CompanyAwardsQuery): string {
  return href(routes.company(slug), {
    role: query.role,
    page: query.page > 1 ? query.page : undefined,
  });
}

/** The team-lead roster state (`?q=&page=`). */
export interface TeamLeadQuery {
  q?: string;
  page: number;
}

export function parseTeamLeadQuery(params: SearchParamsInput): TeamLeadQuery {
  return { q: field(params.q, searchTextSchema), page: page(params.page) };
}

export function teamLeadsHref(query: TeamLeadQuery): string {
  return href(routes.teamLeads, { q: query.q, page: query.page > 1 ? query.page : undefined });
}

export function toTeamLeadParams(query: TeamLeadQuery): TeamLeadListParams {
  return { ...query, pageSize: DEFAULT_PAGE_SIZE };
}
