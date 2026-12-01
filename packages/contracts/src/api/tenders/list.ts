import { z } from 'zod';

import { budgetTypeSchema, opportunityKindSchema, sectorSchema } from '../../enums/opportunity.js';
import { radarSeveritySchema } from '../../enums/radar.js';
import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  deadlinePrecisionSchema,
  noticeProvenanceSchema,
  noticeSourceSchema,
  tenderCategorySchema,
  tenderStageSchema,
} from '../../enums/tenders.js';
import { moneySchema } from '../../primitives/money.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countrySchema,
  httpUrlSchema,
  isoDateSchema,
  isoDateTimeSchema,
  noticeIdSchema,
  projectIdSchema,
} from '../common.js';

/**
 * The submission deadline pinned to a real instant. Upstream publishes a date
 * and a bare wall-clock time; the zone is derived from the notice's country.
 * `precision` says how far the countdown can be trusted.
 */
export const resolvedDeadlineSchema = z.object({
  at: isoDateTimeSchema,
  /** The date as published, in the borrower's calendar. */
  date: isoDateSchema,
  /** The published local time (`17:00`); null when the notice gave none. */
  localTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  /** IANA zone the local time was read in; null when no zone could be derived. */
  timezone: z.string().min(1).max(64).nullable(),
  precision: deadlinePrecisionSchema,
});
export type ResolvedDeadline = z.infer<typeof resolvedDeadlineSchema>;

/** The budget the tender itself states — not its project's financing — and whether it is a ceiling. */
export const tenderBudgetSchema = moneySchema.extend({ type: budgetTypeSchema.nullable() });
export type TenderBudget = z.infer<typeof tenderBudgetSchema>;

/**
 * One row of the tender list. Deliberately compact: it renders thousands of
 * times and is cached at the edge for anonymous visitors, so anything a row
 * does not display belongs on the detail payload.
 */
export const tenderListItemSchema = z.object({
  id: noticeIdSchema,
  source: noticeSourceSchema,
  /**
   * The funder's own name when `source` is `other` (a funder Pintell does not
   * sync). Defaulted, like `provenance`, so a payload cached before the field
   * existed still reads as the bank feed notice it was.
   */
  funderName: z.string().nullable().default(null),
  /** `manual`: a Pintell expert entered the notice; shown as such on its page. */
  provenance: noticeProvenanceSchema.default('feed'),
  noticeType: z.string(),
  stage: tenderStageSchema,
  kind: opportunityKindSchema,
  title: z.string(),
  /** Every country the notice names; the first is the primary one. */
  countries: z.array(countrySchema),
  /**
   * The funder's name for the region a regional notice covers (`Regional: Pacific`),
   * with or without `countries`; null for a country notice. Defaulted so a payload
   * cached before the field existed still reads.
   */
  regionLabel: z.string().nullable().default(null),
  projectId: projectIdSchema.nullable(),
  projectName: z.string().nullable(),
  referenceNo: z.string().nullable(),
  procurementMethodCode: z.string().nullable(),
  procurementMethodName: z.string().nullable(),
  category: tenderCategorySchema,
  /** Set only when `category` is `consulting`. */
  subcategory: consultingSubcategorySchema.nullable(),
  /** Set only on consulting notices that select either a firm or an individual. */
  audience: consultingAudienceSchema.nullable(),
  /** Pintell sector keys, mapped from the bank's own sector labels. */
  sectors: z.array(sectorSchema),
  publishedOn: isoDateSchema.nullable(),
  /** When an announced (`upcoming`) call is planned to open; null when the funder gives no date. */
  plannedOpeningOn: isoDateSchema.nullable().default(null),
  deadline: resolvedDeadlineSchema.nullable(),
  /** Total financing of the parent project, when known — what `sort=value` orders by. */
  projectAmount: moneySchema.nullable(),
  budget: tenderBudgetSchema.nullable(),
  /** Whether at least one readable document is held for the notice. */
  hasDocuments: z.boolean(),
  /** The notice's own page at its publisher; null for a notice entered by hand with none. */
  sourceUrl: httpUrlSchema.nullable(),
  /**
   * The most serious level the risk radar raised on this notice and its award
   * (docs/RADAR.md); null when nothing was raised, the radar has not run yet,
   * or it does not cover the bank. Optional: a cached page and the lists
   * that do not carry it (search hits) read as "no level".
   */
  radarLevel: radarSeveritySchema.nullable().optional(),
});
export type TenderListItem = z.infer<typeof tenderListItemSchema>;

export const tenderListResponseSchema = pageSchema(tenderListItemSchema);
export type TenderListResponse = z.infer<typeof tenderListResponseSchema>;

/** `GET /v1/recommendations` — open tenders ranked by match with the active organization. */
export const recommendationsQuerySchema = pageQuerySchema.extend({
  /** Hide tenders scoring below this (0–100). */
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  /**
   * Only consulting assignments for this audience: `individual` is what an
   * expert account's dashboard asks for. Absent, every open tender.
   */
  audience: consultingAudienceSchema.optional(),
});
export type RecommendationsQuery = z.infer<typeof recommendationsQuerySchema>;

export const recommendationItemSchema = tenderListItemSchema.extend({
  matchScore: z.number().int().min(0).max(100),
  /** Null while a mandatory requirement is still unknown — never read as `false`. */
  hardEligibilityPass: z.boolean().nullable(),
});
export type RecommendationItem = z.infer<typeof recommendationItemSchema>;

export const recommendationsResponseSchema = pageSchema(recommendationItemSchema);
export type RecommendationsResponse = z.infer<typeof recommendationsResponseSchema>;
