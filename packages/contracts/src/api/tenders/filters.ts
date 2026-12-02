import { z } from 'zod';

import { opportunityKindSchema, sectorSchema } from '../../enums/opportunity.js';
import { radarLevelFilterSchema } from '../../enums/radar.js';
import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  noticeSourceSchema,
  tenderCategorySchema,
  tenderStageSchema,
} from '../../enums/tenders.js';
import { pageQuerySchema } from '../../primitives/pagination.js';
import {
  countryGroupSchema,
  countrySchema,
  isoDateSchema,
  isOrderedRange,
  noticeIdSchema,
  projectIdSchema,
  queryBooleanSchema,
  queryListSchema,
  searchTextSchema,
} from '../common.js';

/**
 * List orders. Each has one fixed direction: `published` and `value` newest /
 * largest first, `deadline` soonest first. Without `sort` the server uses
 * `relevance` when `q` is present and `published` otherwise.
 */
export const TENDER_SORTS = ['relevance', 'published', 'deadline', 'value'] as const;
export const tenderSortSchema = z.enum(TENDER_SORTS);
export type TenderSort = z.infer<typeof tenderSortSchema>;

/**
 * Named lists over the same notices. `forecasting`: what is coming (upcoming
 * and potential opportunities), newest first. `job_board`: open calls for
 * individual consultants, soonest deadline first. A filter given explicitly
 * overrides the view's own.
 */
export const TENDER_VIEWS = ['forecasting', 'job_board'] as const;
export const tenderViewSchema = z.enum(TENDER_VIEWS);
export type TenderView = z.infer<typeof tenderViewSchema>;

/**
 * Where an opportunity stands, read top to bottom: `pipeline` a project still
 * being prepared (early intelligence), `forecast` a procurement announced but
 * not yet invited, then the invitation's own life. Values combine with OR.
 */
export const TENDER_STATUSES = ['pipeline', 'forecast', 'open', 'closed', 'awarded'] as const;
export const tenderStatusSchema = z.enum(TENDER_STATUSES);
export type TenderStatus = z.infer<typeof tenderStatusSchema>;

/**
 * Who may respond: an `organisation` (a firm, or any bidder on goods, works
 * and non-consulting services) or an `individual` consultant.
 */
export const TENDER_ELIGIBILITIES = ['organisation', 'individual'] as const;
export const tenderEligibilitySchema = z.enum(TENDER_ELIGIBILITIES);
export type TenderEligibility = z.infer<typeof tenderEligibilitySchema>;

/** How a list filter over a multi-valued field matches: any selected value, or all of them. */
export const FILTER_MATCHES = ['any', 'all'] as const;
export const filterMatchSchema = z.enum(FILTER_MATCHES);
export type FilterMatch = z.infer<typeof filterMatchSchema>;

const noticeTypeSchema = z.string().trim().min(1).max(120);
const procurementMethodSchema = z.string().trim().min(1).max(120);
/** A notice language as upstream names it (`English`, `Spanish; Castilian`). */
const languageSchema = z.string().trim().min(2).max(60);
/** A contracting authority as the notice names its contact organisation. */
const authoritySchema = z.string().trim().min(2).max(300);
/** Free text matched against an upstream field (team lead, agency, status, country). */
const upstreamTextSchema = z.string().trim().min(2).max(120);
/** Parent-project financing in USD, as `projects.total_amount_usd` stores it. */
const usdAmountSchema = z.coerce.number().nonnegative().max(1e13);

/** At most this many ids in one `noticeId` filter: a notification's matches, not a search. */
export const MAX_NOTICE_ID_FILTER = 20;

/**
 * The tender filter set, shared by the list, the facets, saved searches and
 * recommendations. Every list-valued filter matches any of its values; the
 * filters combine with AND.
 */
export const tenderFilterShape = {
  view: tenderViewSchema.optional(),
  q: searchTextSchema.optional(),
  country: queryListSchema(countrySchema).optional(),
  countryGroup: countryGroupSchema.optional(),
  source: queryListSchema(noticeSourceSchema).optional(),
  category: queryListSchema(tenderCategorySchema).optional(),
  /** Only meaningful with `category=consulting`; other categories carry no subcategory. */
  subcategory: queryListSchema(consultingSubcategorySchema).optional(),
  audience: consultingAudienceSchema.optional(),
  /** Pintell sector keys; a notice filed under any of them matches. */
  sector: queryListSchema(sectorSchema).optional(),
  kind: queryListSchema(opportunityKindSchema).optional(),
  /** Upstream notice type names, as the facets list them. */
  noticeType: queryListSchema(noticeTypeSchema).optional(),
  /** Upstream procurement method codes, as the facets list them. */
  procurementMethod: queryListSchema(procurementMethodSchema).optional(),
  stage: queryListSchema(tenderStageSchema).optional(),
  deadlineFrom: isoDateSchema.optional(),
  deadlineTo: isoDateSchema.optional(),
  publishedFrom: isoDateSchema.optional(),
  publishedTo: isoDateSchema.optional(),
  projectId: projectIdSchema.optional(),
  hasDocuments: queryBooleanSchema.optional(),
  /**
   * The actionable feed as one switch (legacy `focus`): `true` is an open
   * opportunity in the focus region, `false` its complement. Absent, neither.
   */
  focus: queryBooleanSchema.optional(),
  /** Exactly these notices (a saved-search notification's matches). */
  noticeId: queryListSchema(noticeIdSchema, MAX_NOTICE_ID_FILTER).optional(),
  /** Case-insensitive part of the primary country's name (`kyrgyz`). */
  countryContains: upstreamTextSchema.optional(),
  /** The upstream notice status, case-insensitive (`Published`, `Cancelled`). */
  noticeStatus: upstreamTextSchema.optional(),
  /** Whether upstream published a deadline at all. */
  hasDeadline: queryBooleanSchema.optional(),
  /**
   * Whether the parent project is mirrored. The `project*` filters below only
   * ever match mirrored projects, so this tells "another project" apart from
   * "not mirrored yet".
   */
  hasProject: queryBooleanSchema.optional(),
  /** Part of a team lead's name; upstream lists several names in one string. */
  projectTeamLead: upstreamTextSchema.optional(),
  /** The project's status, case-insensitive (`Active`, `Closed`). */
  projectStatus: upstreamTextSchema.optional(),
  /** Part of the implementing agency's name. */
  projectAgency: upstreamTextSchema.optional(),
  projectAmountMin: usdAmountSchema.optional(),
  projectAmountMax: usdAmountSchema.optional(),
  /** How `country` matches a notice filed under several countries: any selected one (default) or all. */
  countryMatch: filterMatchSchema.optional(),
  /** How `sector` matches: any selected sector (default) or all of them. */
  sectorMatch: filterMatchSchema.optional(),
  /** Where the opportunity stands; the values combine with OR (see `TENDER_STATUSES`). */
  status: queryListSchema(tenderStatusSchema).optional(),
  eligibility: tenderEligibilitySchema.optional(),
  /** Notice languages, case-insensitive, as the `languages` facet lists them. */
  language: queryListSchema(languageSchema).optional(),
  /** Contracting authorities, exact but case-insensitive, as `GET /tenders/authorities` lists them. */
  authority: queryListSchema(authoritySchema).optional(),
  /** Notices whose content last changed on or after this day (UTC); a re-read that changed nothing does not count. */
  modifiedFrom: isoDateSchema.optional(),
  /** The notice's own budget in USD at the latest ECB rate; a notice without a budget never matches. */
  budgetMin: usdAmountSchema.optional(),
  budgetMax: usdAmountSchema.optional(),
  /** Tenders the risk radar flagged at least this seriously (see `RADAR_LEVEL_FILTERS`). */
  radar: radarLevelFilterSchema.optional(),
};

interface Bounds {
  deadlineFrom?: string | undefined;
  deadlineTo?: string | undefined;
  publishedFrom?: string | undefined;
  publishedTo?: string | undefined;
  projectAmountMin?: number | undefined;
  projectAmountMax?: number | undefined;
  budgetMin?: number | undefined;
  budgetMax?: number | undefined;
}

function checkBounds(value: Bounds, ctx: z.RefinementCtx): void {
  if (!isOrderedRange(value.deadlineFrom, value.deadlineTo)) {
    ctx.addIssue({
      code: 'custom',
      path: ['deadlineTo'],
      message: 'deadlineTo is before deadlineFrom',
    });
  }
  if (!isOrderedRange(value.publishedFrom, value.publishedTo)) {
    ctx.addIssue({
      code: 'custom',
      path: ['publishedTo'],
      message: 'publishedTo is before publishedFrom',
    });
  }
  if (
    value.projectAmountMin !== undefined &&
    value.projectAmountMax !== undefined &&
    value.projectAmountMax < value.projectAmountMin
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['projectAmountMax'],
      message: 'projectAmountMax is below projectAmountMin',
    });
  }
  if (
    value.budgetMin !== undefined &&
    value.budgetMax !== undefined &&
    value.budgetMax < value.budgetMin
  ) {
    ctx.addIssue({ code: 'custom', path: ['budgetMax'], message: 'budgetMax is below budgetMin' });
  }
}

export const tenderFiltersSchema = z.object(tenderFilterShape).superRefine(checkBounds);
export type TenderFilters = z.infer<typeof tenderFiltersSchema>;

/** `GET /v1/tenders` */
export const tenderListQuerySchema = z
  .object({
    ...tenderFilterShape,
    ...pageQuerySchema.shape,
    sort: tenderSortSchema.optional(),
  })
  .superRefine(checkBounds);
export type TenderListQuery = z.infer<typeof tenderListQuerySchema>;

/** `GET /v1/tenders/facets` — the same filters, no paging. */
export const tenderFacetsQuerySchema = tenderFiltersSchema;
export type TenderFacetsQuery = TenderFilters;
