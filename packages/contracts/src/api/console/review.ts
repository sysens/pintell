import { z } from 'zod';

import { expressionNodeSchema } from '../../compliance/expression.js';
import {
  appliesToSchema,
  extractionLayerSchema,
  groundingSchema,
  importanceSchema,
  reviewStatusSchema,
} from '../../enums/compliance.js';
import { requirementGroupSchema } from '../../enums/product.js';
import { pageQuerySchema, pageSchema } from '../../primitives/pagination.js';
import {
  countrySchema,
  hasAnyField,
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  localizedTextSchema,
  NO_FIELDS_MESSAGE,
  noticeIdSchema,
  queryBooleanSchema,
  queryIntSchema,
  queryListSchema,
  searchTextSchema,
} from '../common.js';
import { storedRequirementKeySchema } from '../compliance/requirements.js';
import { operatorRefSchema } from './organizations.js';

const countSchema = z.number().int().nonnegative();

/**
 * One extracted requirement as operators audit it — every grounding state and
 * review status, with the notice it belongs to named on the row.
 */
export const consoleRequirementSchema = z.object({
  id: idSchema,
  noticeId: noticeIdSchema,
  noticeTitle: z.string(),
  noticeCountry: countrySchema.nullable(),
  noticeDeadlineDate: isoDateSchema.nullable(),
  layer: extractionLayerSchema,
  key: storedRequirementKeySchema,
  group: requirementGroupSchema,
  labels: localizedTextSchema,
  /** The expression as a sentence, rendered by the code that evaluates it. */
  description: z.string(),
  expression: expressionNodeSchema,
  appliesTo: appliesToSchema,
  isMandatory: z.boolean(),
  importance: importanceSchema,
  grounding: groundingSchema,
  reviewStatus: reviewStatusSchema,
  confidence: z.number().min(0).max(1),
  evidenceQuote: z.string(),
  sourceDocumentId: idSchema.nullable(),
  /** Set when extracted from an organization's private upload. */
  ownerOrganizationId: idSchema.nullable(),
  runId: idSchema.nullable(),
  createdAt: isoDateTimeSchema,
  reviewedAt: isoDateTimeSchema.nullable(),
  reviewedBy: operatorRefSchema.nullable(),
  reviewNote: z.string().nullable(),
});
export type ConsoleRequirement = z.infer<typeof consoleRequirementSchema>;

/** `GET /v1/console/requirements` — the audit list; `reviewStatus=pending` is the review queue. */
export const consoleRequirementListQuerySchema = pageQuerySchema.extend({
  grounding: queryListSchema(groundingSchema).optional(),
  layer: queryListSchema(extractionLayerSchema).optional(),
  key: storedRequirementKeySchema.optional(),
  importance: queryListSchema(importanceSchema).optional(),
  reviewStatus: queryListSchema(reviewStatusSchema).optional(),
  noticeId: noticeIdSchema.optional(),
  documentId: idSchema.optional(),
  isMandatory: queryBooleanSchema.optional(),
  appliesTo: queryListSchema(appliesToSchema).optional(),
  q: searchTextSchema.optional(),
});
export type ConsoleRequirementListQuery = z.infer<typeof consoleRequirementListQuerySchema>;

/**
 * `GET /v1/console/requirements/notices` — the tenders that have requirements,
 * for the audit's tender picker. Built from the requirement rows, so it only
 * offers tenders that return rows; `q` matches the id or the title.
 */
export const requirementNoticeListQuerySchema = z.object({
  q: searchTextSchema.optional(),
  limit: queryIntSchema(1, 100).default(50),
});
export type RequirementNoticeListQuery = z.infer<typeof requirementNoticeListQuerySchema>;

export const requirementNoticeListResponseSchema = z.object({
  items: z.array(
    z.object({ noticeId: noticeIdSchema, title: z.string(), requirements: countSchema }),
  ),
});
export type RequirementNoticeListResponse = z.infer<typeof requirementNoticeListResponseSchema>;

export const consoleRequirementListResponseSchema = pageSchema(consoleRequirementSchema);
export type ConsoleRequirementListResponse = z.infer<typeof consoleRequirementListResponseSchema>;

export const REVIEW_DECISIONS = ['approved', 'rejected'] as const;
export const reviewDecisionSchema = z.enum(REVIEW_DECISIONS);
export type ReviewDecision = z.infer<typeof reviewDecisionSchema>;

/** `POST /v1/console/requirements/:id/review` — a rejected row never reaches a vendor. */
export const reviewRequirementBodySchema = z.object({
  decision: reviewDecisionSchema,
  note: z.string().trim().min(1).max(1000).optional(),
});
export type ReviewRequirementBody = z.infer<typeof reviewRequirementBodySchema>;

/** One entry of the requirement-key vocabulary (R9). */
export const requirementKeyDefinitionSchema = z.object({
  key: storedRequirementKeySchema,
  labels: localizedTextSchema,
  description: z.string().nullable(),
  group: requirementGroupSchema,
  /** Seeded from the contracts enum; cannot be deleted, only deactivated. */
  isCanonical: z.boolean(),
  /** Inactive keys are no longer offered to the model. */
  active: z.boolean(),
  /** Stored requirements using the key. */
  usage: countSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type RequirementKeyDefinition = z.infer<typeof requirementKeyDefinitionSchema>;

/** `GET /v1/console/requirement-keys` — the whole vocabulary (hundreds at most). */
export const requirementKeyListQuerySchema = z.object({
  q: searchTextSchema.optional(),
  group: requirementGroupSchema.optional(),
  /** Only `other:` keys awaiting promotion. */
  pendingOnly: queryBooleanSchema.optional(),
  includeInactive: queryBooleanSchema.optional(),
});
export type RequirementKeyListQuery = z.infer<typeof requirementKeyListQuerySchema>;

export const requirementKeyListResponseSchema = z.object({
  items: z.array(requirementKeyDefinitionSchema),
});
export type RequirementKeyListResponse = z.infer<typeof requirementKeyListResponseSchema>;

export const requirementKeyParamsSchema = z.object({ key: storedRequirementKeySchema });
export type RequirementKeyParams = z.infer<typeof requirementKeyParamsSchema>;

/** `POST /v1/console/requirement-keys` — a new vocabulary key (not in the `other:` namespace). */
export const createRequirementKeyBodySchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{1,56}$/, 'Expected snake_case'),
  labels: localizedTextSchema,
  description: z.string().trim().min(1).max(1000).nullable().default(null),
  group: requirementGroupSchema,
});
export type CreateRequirementKeyBody = z.infer<typeof createRequirementKeyBodySchema>;

/** `PATCH /v1/console/requirement-keys/:key` */
export const updateRequirementKeyBodySchema = z
  .object({
    labels: localizedTextSchema.optional(),
    description: z.string().trim().min(1).max(1000).nullable().optional(),
    group: requirementGroupSchema.optional(),
    active: z.boolean().optional(),
  })
  .refine(hasAnyField, NO_FIELDS_MESSAGE);
export type UpdateRequirementKeyBody = z.infer<typeof updateRequirementKeyBodySchema>;

/**
 * `POST /v1/console/requirement-keys/:key/merge` — re-files every requirement
 * under `into` (promoting an `other:` key) and deletes the merged key.
 */
export const mergeRequirementKeyBodySchema = z.object({
  into: storedRequirementKeySchema,
});
export type MergeRequirementKeyBody = z.infer<typeof mergeRequirementKeyBodySchema>;

export const mergeRequirementKeyResponseSchema = z.object({
  moved: countSchema,
  into: requirementKeyDefinitionSchema,
});
export type MergeRequirementKeyResponse = z.infer<typeof mergeRequirementKeyResponseSchema>;
