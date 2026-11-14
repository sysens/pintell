import { z } from 'zod';

import { positionProfileShape } from '../../compliance/requirement.js';
import { extractionLayerSchema } from '../../enums/compliance.js';
import { factOriginSchema, positionAssessmentSchema } from '../../enums/opportunity.js';
import { cefrLevelSchema, degreeSchema, languageProficiencySchema } from '../../enums/platform.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  idSchema,
  localizedTextSchema,
  noticeIdSchema,
  queryIntSchema,
  queryListSchema,
  searchTextSchema,
  slugSchema,
} from '../common.js';
import { excludedCountsSchema, extractionProgressSchema } from '../compliance/requirements.js';
import { expertDirectoryCardSchema } from './profile.js';

const countSchema = z.number().int().nonnegative();

export const EXPERT_SORTS = ['name', 'updated', 'experience'] as const;
export const expertSortSchema = z.enum(EXPERT_SORTS);
export type ExpertSort = z.infer<typeof expertSortSchema>;

/** The member directory's orders: the console's plus names Z–A (legacy `-full_name`). */
export const EXPERT_DIRECTORY_SORTS = ['name', 'name_desc', 'updated', 'experience'] as const;
export const expertDirectorySortSchema = z.enum(EXPERT_DIRECTORY_SORTS);
export type ExpertDirectorySort = z.infer<typeof expertDirectorySortSchema>;

/**
 * Directory filters. Taxonomy filters take slugs, vocabulary filters take term
 * ids (from the facet endpoint). Lists match any value; filters combine with AND.
 */
export const expertFilterShape = {
  q: searchTextSchema.optional(),
  role: queryListSchema(slugSchema).optional(),
  family: queryListSchema(slugSchema).optional(),
  category: queryListSchema(idSchema).optional(),
  job: queryListSchema(idSchema).optional(),
  skill: queryListSchema(idSchema).optional(),
  company: queryListSchema(idSchema).optional(),
  region: queryListSchema(idSchema).optional(),
  institution: queryListSchema(idSchema).optional(),
  organization: queryListSchema(idSchema).optional(),
  certificate: queryListSchema(idSchema).optional(),
  issuer: queryListSchema(idSchema).optional(),
  /** Minimum degree: `master` also matches `phd`. */
  degree: degreeSchema.optional(),
  language: idSchema.optional(),
  /** Minimum CEFR level for `language`: `B2` also matches C1 and C2. */
  languageLevel: cefrLevelSchema.optional(),
  proficiency: languageProficiencySchema.optional(),
  minExperienceYears: queryIntSchema(0, 60).optional(),
};

export const expertFiltersSchema = z.object(expertFilterShape);
export type ExpertFilters = z.infer<typeof expertFiltersSchema>;

/** The console's list query; the member directory takes `expertDirectoryQuerySchema`. */
export const expertListQuerySchema = z.object({
  ...expertFilterShape,
  ...pageQuerySchema.shape,
  sort: expertSortSchema.default('name'),
});
export type ExpertListQuery = z.infer<typeof expertListQuerySchema>;

/**
 * The member directory's filters. Several `language` values match anyone who
 * speaks one of them (legacy L-55); level and proficiency then apply to that
 * language row. A single value is accepted as a one-item list.
 */
export const expertDirectoryFilterShape = {
  ...expertFilterShape,
  language: queryListSchema(idSchema, 10).optional(),
};
export const expertDirectoryFiltersSchema = z.object(expertDirectoryFilterShape);
export type ExpertDirectoryFilters = z.infer<typeof expertDirectoryFiltersSchema>;

/** `GET /v1/experts` */
export const expertDirectoryQuerySchema = z.object({
  ...expertDirectoryFilterShape,
  ...pageQuerySchema.shape,
  sort: expertDirectorySortSchema.default('name'),
});
export type ExpertDirectoryQuery = z.infer<typeof expertDirectoryQuerySchema>;

export const expertListResponseSchema = pageSchema(expertDirectoryCardSchema);
export type ExpertListResponse = z.infer<typeof expertListResponseSchema>;

/** Filters whose values can be counted under the other active filters. */
export const EXPERT_FACETS = [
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
] as const;
export const expertFacetSchema = z.enum(EXPERT_FACETS);
export type ExpertFacet = z.infer<typeof expertFacetSchema>;

/** `GET /v1/experts/facets/:facet` */
export const expertFacetParamsSchema = z.object({ facet: expertFacetSchema });
export type ExpertFacetParams = z.infer<typeof expertFacetParamsSchema>;

/** A facet value: a slug for `role`/`family`, a term or category id otherwise. */
export const expertFacetValueSchema = z.union([idSchema, slugSchema]);

const facetOptionsShape = {
  /** Narrows the facet's own values by name (type-ahead). */
  contains: searchTextSchema.optional(),
  limit: queryIntSchema(1, 100).default(30),
  /**
   * Answers exactly these values, by name, counted under the other filters with
   * zero included (legacy facet `id=`): how a chosen value keeps its name once
   * nobody matches it. `contains` and `limit` do not apply.
   */
  id: queryListSchema(expertFacetValueSchema).optional(),
};

/** The console's facet query (one language); the endpoint parses `expertDirectoryFacetQuerySchema`. */
export const expertFacetQuerySchema = z.object({ ...expertFilterShape, ...facetOptionsShape });
export type ExpertFacetQuery = z.infer<typeof expertFacetQuerySchema>;

export const expertDirectoryFacetQuerySchema = z.object({
  ...expertDirectoryFilterShape,
  ...facetOptionsShape,
});
export type ExpertDirectoryFacetQuery = z.infer<typeof expertDirectoryFacetQuerySchema>;

export const expertFacetResponseSchema = z.object({
  facet: expertFacetSchema,
  items: z.array(
    z.object({
      /** A slug for `role`/`family`, a term or category id otherwise. */
      value: z.string().min(1),
      /** In the request locale. */
      name: z.string(),
      count: countSchema,
    }),
  ),
});
export type ExpertFacetResponse = z.infer<typeof expertFacetResponseSchema>;

/** `GET /v1/experts/taxonomy` — five families of roles, and the active categories. */
export const expertTaxonomySchema = z.object({
  families: z.array(
    z.object({
      slug: slugSchema,
      name: localizedTextSchema,
      roles: z.array(
        z.object({
          slug: slugSchema,
          name: localizedTextSchema,
          /** Zero is a gap worth showing, not a reason to hide the role. */
          expertCount: countSchema,
        }),
      ),
    }),
  ),
  categories: z.array(z.object({ id: idSchema, name: z.string(), expertCount: countSchema })),
});
export type ExpertTaxonomy = z.infer<typeof expertTaxonomySchema>;

/**
 * An expert position a tender names. `extracted`: read out of its text with the
 * quote attached. `source_form`: a row of the bank's own personnel table
 * (layer L1), whose quote is the row as the form prints it; where the bank
 * publishes the table its rows replace the extracted list.
 */
export const tenderExpertPositionSchema = z.object({
  id: idSchema,
  title: z.string(),
  origin: factOriginSchema,
  /**
   * Where the position sits in the team, the points its CV can earn and the
   * minimum it asks, in parts (code, team list, key or non-key, international
   * or national, team leader, points, education, general and specific years,
   * similar assignments, languages). Null wherever the tender is silent.
   */
  ...positionProfileShape,
  personMonths: z.number().nonnegative().nullable(),
  /** The minimum education and experience the position requires, in the tender's words. */
  minimumQualifications: z.string().nullable(),
  /** Scored or pass/fail; null when the tender does not say. */
  assessment: positionAssessmentSchema.nullable(),
  /** Null when the taxonomy has no role for what the tender named; nobody is suggested then. */
  roleSlug: slugSchema.nullable(),
  count: z.number().int().min(1),
  isMandatory: z.boolean(),
  layer: extractionLayerSchema,
  grounding: z.literal('verified'),
  evidenceQuote: z.string().min(1),
  sourceDocumentId: idSchema.nullable(),
});
export type TenderExpertPosition = z.infer<typeof tenderExpertPositionSchema>;

/**
 * `GET /v1/tenders/:id/experts`. Render from `positions` and look candidates
 * up per position's `roleSlug`, never the reverse: a position without a role
 * contributes no candidate group.
 */
export const tenderExpertsSchema = z.object({
  noticeId: noticeIdSchema,
  extraction: extractionProgressSchema,
  positions: z.array(tenderExpertPositionSchema),
  candidates: z.array(
    z.object({
      roleSlug: slugSchema,
      experts: z.array(expertDirectoryCardSchema),
      /** Directory size for the role; `experts` is the first few. */
      total: countSchema,
    }),
  ),
  excluded: excludedCountsSchema,
});
export type TenderExperts = z.infer<typeof tenderExpertsSchema>;
