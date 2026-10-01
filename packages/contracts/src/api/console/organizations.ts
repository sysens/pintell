import { z } from 'zod';

import { vendorCapabilitySchema } from '../../compliance/vendor-profile.js';
import { accountTypeSchema } from '../../enums/account.js';
import {
  organizationKindSchema,
  organizationRoleSchema,
  organizationStatusSchema,
  planSchema,
} from '../../enums/platform.js';
import {
  cursorPageSchema,
  cursorQuerySchema,
  pageQuerySchema,
  pageSchema,
} from '../../primitives/pagination.js';
import {
  countrySchema,
  hasAnyField,
  idSchema,
  isoDateTimeSchema,
  NO_FIELDS_MESSAGE,
  periodSchema,
  searchTextSchema,
} from '../common.js';
import { tokenUsagePeriodSchema, vendorSectorSchema } from '../organization/organization.js';

const countSchema = z.number().int().nonnegative();

/** An operator, as named on review stamps. */
export const operatorRefSchema = z.object({
  id: idSchema,
  name: z.string().nullable(),
});
export type OperatorRef = z.infer<typeof operatorRefSchema>;

/** A vendor organization as operators review it. */
export const consoleOrganizationSchema = z.object({
  id: idSchema,
  name: z.string(),
  slug: z.string().nullable(),
  status: organizationStatusSchema,
  plan: planSchema,
  kind: organizationKindSchema.nullable(),
  country: countrySchema.nullable(),
  memberCount: countSchema,
  /** This organization's own monthly limit; null when it follows the plan policy. */
  tokenLimitOverride: countSchema.nullable(),
  /** What applies this period; null means unlimited. */
  effectiveLimit: countSchema.nullable(),
  usedTokens: countSchema,
  requests: countSchema,
  createdAt: isoDateTimeSchema,
  reviewedAt: isoDateTimeSchema.nullable(),
  reviewedBy: operatorRefSchema.nullable(),
  /** Last request a member made with this organization active (tracked every few minutes). */
  lastActiveAt: isoDateTimeSchema.nullable(),
});
export type ConsoleOrganization = z.infer<typeof consoleOrganizationSchema>;

/** `GET /v1/console/organizations` — pending first, then newest. */
export const consoleOrganizationListQuerySchema = pageQuerySchema.extend({
  status: organizationStatusSchema.optional(),
  plan: planSchema.optional(),
  /** Companies or experts, as derived from the kind (`accountTypeOf`). */
  accountType: accountTypeSchema.optional(),
  q: searchTextSchema.optional(),
});
export type ConsoleOrganizationListQuery = z.infer<typeof consoleOrganizationListQuerySchema>;

export const consoleOrganizationListResponseSchema = pageSchema(consoleOrganizationSchema).extend({
  summary: z.object({
    total: countSchema,
    pending: countSchema,
    confirmed: countSchema,
    rejected: countSchema,
    period: periodSchema,
    tokensThisPeriod: countSchema,
    requestsThisPeriod: countSchema,
  }),
});
export type ConsoleOrganizationListResponse = z.infer<typeof consoleOrganizationListResponseSchema>;

/** `GET /v1/console/organizations/:id` */
export const consoleOrganizationDetailSchema = consoleOrganizationSchema.extend({
  reviewNote: z.string().nullable(),
  members: z.array(
    z.object({
      userId: idSchema,
      fullName: z.string().nullable(),
      email: z.string().max(320).nullable(),
      role: organizationRoleSchema,
      joinedAt: isoDateTimeSchema,
      /** Last authenticated request of the person, in any organization. */
      lastSeenAt: isoDateTimeSchema.nullable(),
    }),
  ),
  /** Newest period first, at most twelve. */
  usage: z.array(tokenUsagePeriodSchema),
});
export type ConsoleOrganizationDetail = z.infer<typeof consoleOrganizationDetailSchema>;

/**
 * `GET /v1/console/organizations/:id/profile` — what the organization declares
 * about itself, read-only (the fields the vendor edits on the web). A capability
 * key that is absent is "not declared"; a collection present as `[]` is
 * "declared none". `updatedAt` is null until the vendor first saves.
 */
export const consoleVendorProfileSchema = z.object({
  organizationId: idSchema,
  kind: organizationKindSchema.nullable(),
  country: countrySchema.nullable(),
  sectors: z.array(vendorSectorSchema),
  countries: z.array(countrySchema),
  capability: vendorCapabilitySchema,
  /** When the organization agreed to its declarations being stored. */
  consentedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema.nullable(),
  updatedAt: isoDateTimeSchema.nullable(),
  /** The member who saved last; null when unknown or since removed. */
  updatedBy: z.object({ id: idSchema, name: z.string().nullable() }).nullable(),
});
export type ConsoleVendorProfile = z.infer<typeof consoleVendorProfileSchema>;

/**
 * `PATCH /v1/console/organizations/:id`. A rejection must say why: the note is
 * what the vendor is shown. `tokenLimitOverride: null` returns the organization
 * to its plan's policy.
 */
export const updateConsoleOrganizationBodySchema = z
  .object({
    status: organizationStatusSchema.exclude(['pending']).optional(),
    note: z.string().trim().min(1).max(1000).optional(),
    plan: planSchema.optional(),
    tokenLimitOverride: countSchema.nullable().optional(),
  })
  .refine(hasAnyField, NO_FIELDS_MESSAGE)
  .refine((body) => body.status !== 'rejected' || body.note !== undefined, {
    message: 'A rejection requires a note',
    path: ['note'],
  });
export type UpdateConsoleOrganizationBody = z.infer<typeof updateConsoleOrganizationBodySchema>;

/** Most organizations one bulk decision may cover (a page of the review queue and then some). */
export const MAX_BULK_ORGANIZATIONS = 100;

/**
 * `POST /v1/console/organizations/review` — one decision for several
 * organizations (legacy admin "confirm/reject selected"). Each is decided on
 * its own, exactly as a single PATCH would; one failure does not undo the rest.
 */
export const bulkOrganizationReviewBodySchema = z
  .object({
    ids: z
      .array(idSchema)
      .min(1)
      .max(MAX_BULK_ORGANIZATIONS)
      .refine((ids) => new Set(ids).size === ids.length, 'Organizations must be unique'),
    status: organizationStatusSchema.exclude(['pending']),
    note: z.string().trim().min(1).max(1000).optional(),
  })
  .refine((body) => body.status !== 'rejected' || body.note !== undefined, {
    message: 'A rejection requires a note',
    path: ['note'],
  });
export type BulkOrganizationReviewBody = z.infer<typeof bulkOrganizationReviewBodySchema>;

export const BULK_REVIEW_OUTCOMES = ['updated', 'unchanged', 'not_found', 'failed'] as const;
export const bulkReviewOutcomeSchema = z.enum(BULK_REVIEW_OUTCOMES);
export type BulkReviewOutcome = z.infer<typeof bulkReviewOutcomeSchema>;

export const bulkOrganizationReviewResponseSchema = z.object({
  results: z.array(z.object({ id: idSchema, outcome: bulkReviewOutcomeSchema })),
});
export type BulkOrganizationReviewResponse = z.infer<typeof bulkOrganizationReviewResponseSchema>;

/** One question a member asked, and what answering it cost. */
export const organizationQuestionSchema = z.object({
  id: idSchema,
  conversationId: idSchema,
  conversationTitle: z.string(),
  userId: idSchema.nullable(),
  userName: z.string().nullable(),
  text: z.string(),
  createdAt: isoDateTimeSchema,
  /** Null when no answer followed — an interrupted turn, not a free one. */
  inputTokens: countSchema.nullable(),
  outputTokens: countSchema.nullable(),
  model: z.string().nullable(),
});
export type OrganizationQuestion = z.infer<typeof organizationQuestionSchema>;

/** `GET /v1/console/organizations/:id/questions` — newest first. */
export const organizationQuestionsQuerySchema = cursorQuerySchema;
export type OrganizationQuestionsQuery = z.infer<typeof organizationQuestionsQuerySchema>;

export const organizationQuestionsResponseSchema = cursorPageSchema(organizationQuestionSchema);
export type OrganizationQuestionsResponse = z.infer<typeof organizationQuestionsResponseSchema>;

/** Monthly model-token allowance per plan; null means unlimited. */
export const planTokenLimitsSchema = z.object({
  trial: countSchema.nullable(),
  standard: countSchema.nullable(),
  enterprise: countSchema.nullable(),
});
export type PlanTokenLimits = z.infer<typeof planTokenLimitsSchema>;

/** `GET /v1/console/quota-policy` */
export const quotaPolicySchema = z.object({
  monthlyTokens: planTokenLimitsSchema,
  updatedAt: isoDateTimeSchema.nullable(),
  updatedBy: operatorRefSchema.nullable(),
});
export type QuotaPolicy = z.infer<typeof quotaPolicySchema>;

/** `PUT /v1/console/quota-policy` */
export const quotaPolicyBodySchema = z.object({
  monthlyTokens: planTokenLimitsSchema,
});
export type QuotaPolicyBody = z.infer<typeof quotaPolicyBodySchema>;
