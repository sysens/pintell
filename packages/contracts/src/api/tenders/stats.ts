import { z } from 'zod';

import { sectorSchema } from '../../enums/opportunity.js';
import { syncRunStatusSchema } from '../../enums/platform.js';
import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  noticeSourceSchema,
  syncedSourceSchema,
  tenderCategorySchema,
  tenderStageSchema,
} from '../../enums/tenders.js';
import {
  countryGroupSchema,
  facetBucketSchema,
  facetCountSchema,
  isoDateSchema,
  isoDateTimeSchema,
} from '../common.js';

const countSchema = z.number().int().nonnegative();
const iso2Schema = z.string().regex(/^[A-Z]{2}$/, 'Expected an ISO 3166-1 alpha-2 code');

/** `GET /v1/tenders/facets` — value counts per filter under the other active filters. */
export const tenderFacetsSchema = z.object({
  total: countSchema,
  countries: z.array(facetCountSchema),
  /** Focus groups; labels and descriptions come from i18n by `value`. */
  countryGroups: z.array(
    z.object({
      value: countryGroupSchema,
      count: countSchema,
      /** Every member, zero-counted; `iso2` lets the client draw its flag. */
      countries: z.array(facetCountSchema.extend({ iso2: iso2Schema.nullable() })),
    }),
  ),
  sources: z.array(facetBucketSchema(noticeSourceSchema)),
  categories: z.array(facetBucketSchema(tenderCategorySchema)),
  subcategories: z.array(facetBucketSchema(consultingSubcategorySchema)),
  audiences: z.array(facetBucketSchema(consultingAudienceSchema)),
  /** Pintell sector keys; a notice filed under several sectors counts in each. */
  sectors: z.array(facetBucketSchema(sectorSchema)),
  noticeTypes: z.array(facetCountSchema),
  /** `value` is the method code, `label` its upstream name. */
  procurementMethods: z.array(facetCountSchema),
  stages: z.array(facetBucketSchema(tenderStageSchema)),
  /** Notice languages as upstream names them; `value` is what the `language` filter takes. */
  languages: z.array(facetCountSchema),
});
export type TenderFacets = z.infer<typeof tenderFacetsSchema>;

/** `GET /v1/tenders/authorities` — contracting authorities whose name contains `q`. */
export const tenderAuthoritiesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
export type TenderAuthoritiesQuery = z.infer<typeof tenderAuthoritiesQuerySchema>;

/** Most notices first; `value` is what the `authority` filter takes. */
export const tenderAuthoritiesSchema = z.object({ items: z.array(facetCountSchema) });
export type TenderAuthorities = z.infer<typeof tenderAuthoritiesSchema>;

/**
 * How far the World Bank archive walk has got. Partition counts rather than
 * row counts, because row totals are unknown until a partition is first read.
 */
export const archiveProgressSchema = z.object({
  enabled: z.boolean(),
  partitionsTotal: countSchema,
  partitionsCompleted: countSchema,
  partitionsPending: countSchema,
  /** 0–100, share of partitions finished. */
  percent: z.number().min(0).max(100),
  rowsWalked: countSchema,
  rowsReachableKnown: countSchema,
  noticesStored: countSchema,
  upstreamTotal: countSchema.nullable(),
  complete: z.boolean(),
});
export type ArchiveProgress = z.infer<typeof archiveProgressSchema>;

/** Freshness of one synced bank. */
export const sourceStatsSchema = z.object({
  source: syncedSourceSchema,
  notices: countSchema,
  openNotices: countSchema,
  lastSyncedAt: isoDateTimeSchema.nullable(),
  lastRunStatus: syncRunStatusSchema.nullable(),
});
export type SourceStats = z.infer<typeof sourceStatsSchema>;

/**
 * The actionable feed's headline figures (`focus=true`): open opportunities in
 * the focus region. `categorised` counts those with a sector, so the page can
 * say how much of the feed the classifier has placed.
 */
export const focusStatsSchema = z.object({
  total: countSchema,
  closingToday: countSchema,
  categorised: countSchema,
  /** Focus countries with at least one open opportunity. */
  countries: countSchema,
});
export type FocusStats = z.infer<typeof focusStatsSchema>;

/** `GET /v1/tenders/stats` */
export const tenderStatsSchema = z.object({
  totalNotices: countSchema,
  openNotices: countSchema,
  closingToday: countSchema,
  countries: countSchema,
  earliestPublishedOn: isoDateSchema.nullable(),
  latestPublishedOn: isoDateSchema.nullable(),
  lastSyncedAt: isoDateTimeSchema.nullable(),
  sources: z.array(sourceStatsSchema),
  archive: archiveProgressSchema,
  focus: focusStatsSchema,
});
export type TenderStats = z.infer<typeof tenderStatsSchema>;
