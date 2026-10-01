import { z } from 'zod';

import {
  bidderRoleSchema,
  consultingSubcategorySchema,
  emailSourceSchema,
  tenderCategorySchema,
} from '../../enums/tenders.js';
import { moneySchema } from '../../primitives/money.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countrySchema,
  facetBucketSchema,
  facetCountSchema,
  httpUrlSchema,
  isoDateSchema,
  isoDateTimeSchema,
  noticeIdSchema,
  projectIdSchema,
  searchTextSchema,
  slugSchema,
} from '../common.js';
import { profileLinkSchema } from './contacts.js';
import { tenderListItemSchema } from './list.js';

const countSchema = z.number().int().nonnegative();

export const COMPANY_SORTS = ['wins', 'latest', 'value', 'name'] as const;
export const companySortSchema = z.enum(COMPANY_SORTS);
export type CompanySort = z.infer<typeof companySortSchema>;

/** `GET /v1/companies` */
export const companyListQuerySchema = pageQuerySchema.extend({
  q: searchTextSchema.optional(),
  country: countrySchema.optional(),
  category: tenderCategorySchema.optional(),
  sort: companySortSchema.default('wins'),
});
export type CompanyListQuery = z.infer<typeof companyListQuerySchema>;

/** One supplier in the competitor roster, aggregated across its awards. */
export const companyRowSchema = z.object({
  slug: slugSchema,
  name: z.string(),
  country: countrySchema.nullable(),
  website: httpUrlSchema.nullable(),
  websiteSource: z.string().nullable(),
  wins: countSchema,
  /**
   * Sum of contract prices of USD awards only — adding prices in different
   * currencies would be meaningless. `usdAwards` says how many wins it covers.
   */
  totalUsd: z.number().nonnegative().nullable(),
  usdAwards: countSchema,
  firstAwardDate: isoDateSchema.nullable(),
  latestAwardDate: isoDateSchema.nullable(),
});
export type CompanyRow = z.infer<typeof companyRowSchema>;

export const companyListResponseSchema = pageSchema(companyRowSchema);
export type CompanyListResponse = z.infer<typeof companyListResponseSchema>;

/** `GET /v1/companies/:slug` — the award list is paged with these params. */
export const companyDetailQuerySchema = pageQuerySchema.extend({
  role: bidderRoleSchema.optional(),
});
export type CompanyDetailQuery = z.infer<typeof companyDetailQuerySchema>;

/** One award notice the company appears on, and the role it held there. */
export const companyAwardSchema = z.object({
  noticeId: noticeIdSchema,
  title: z.string(),
  countries: z.array(countrySchema),
  category: tenderCategorySchema,
  subcategory: consultingSubcategorySchema.nullable(),
  role: bidderRoleSchema,
  awardDate: isoDateSchema.nullable(),
  contractPrice: moneySchema.nullable(),
  /** The other joint-venture members when the company bid as part of one. */
  jvPartners: z.array(z.string()),
  /** Null for a notice entered by hand with no published page. */
  sourceUrl: httpUrlSchema.nullable(),
});
export type CompanyAward = z.infer<typeof companyAwardSchema>;

export const companyDetailSchema = z.object({
  company: companyRowSchema,
  byCategory: z.array(facetBucketSchema(tenderCategorySchema)),
  byCountry: z.array(facetCountSchema),
  byRole: z.array(facetBucketSchema(bidderRoleSchema)),
  awards: pageSchema(companyAwardSchema),
});
export type CompanyDetail = z.infer<typeof companyDetailSchema>;

/**
 * `GET /v1/team-leads/:slug` — one World Bank team lead. Professional
 * information only: title, unit, duty station, a work address and public
 * professional URLs. The portrait is referenced on the Bank's CDN, never re-hosted.
 */
export const teamLeadDetailSchema = z.object({
  slug: slugSchema,
  name: z.string(),
  title: z.string().nullable(),
  unit: z.string().nullable(),
  countryOffice: z.string().nullable(),
  organization: z.string().nullable(),
  workEmail: z.string().max(320).nullable(),
  emailSource: emailSourceSchema.nullable(),
  emailConfidence: z.number().min(0).max(1).nullable(),
  profileUrl: httpUrlSchema.nullable(),
  bankPageUrl: httpUrlSchema.nullable(),
  bio: z.string().nullable(),
  photoUrl: httpUrlSchema.nullable(),
  links: z.array(profileLinkSchema),
  summary: z.string().nullable(),
  checkedAt: isoDateTimeSchema.nullable(),
  stats: z.object({ projects: countSchema, notices: countSchema, openNotices: countSchema }),
  projects: z.array(
    z.object({
      id: projectIdSchema,
      name: z.string(),
      country: countrySchema.nullable(),
      status: z.string().nullable(),
      implementingAgency: z.string().nullable(),
      totalAmount: moneySchema.nullable(),
      projectUrl: httpUrlSchema.nullable(),
    }),
  ),
  /** Notices of the lead's projects, open ones first (capped). */
  notices: z.array(tenderListItemSchema),
});
export type TeamLeadDetail = z.infer<typeof teamLeadDetailSchema>;

/** `GET /v1/tenders/:id/partners` */
export const partnersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(30).default(10),
});
export type PartnersQuery = z.infer<typeof partnersQuerySchema>;

/**
 * A joint-venture partner suggestion: a company that has won work in the same
 * category and/or country, with the awards that justify the suggestion.
 */
export const partnerSuggestionSchema = z.object({
  company: companyRowSchema,
  sameCategoryWins: countSchema,
  sameCountryWins: countSchema,
  /** The awards the suggestion rests on, most relevant first. */
  evidence: z.array(companyAwardSchema).min(1),
});
export type PartnerSuggestion = z.infer<typeof partnerSuggestionSchema>;

export const partnersResponseSchema = z.object({
  items: z.array(partnerSuggestionSchema),
});
export type PartnersResponse = z.infer<typeof partnersResponseSchema>;
