import { z } from 'zod';

import { vendorCapabilitySchema } from '../../compliance/vendor-profile.js';
import {
  consoleModuleSchema,
  organizationKindSchema,
  organizationRoleSchema,
  organizationStatusSchema,
  planSchema,
} from '../../enums/platform.js';
import { tenderCategorySchema } from '../../enums/tenders.js';
import {
  countrySchema,
  httpUrlSchema,
  idSchema,
  isoDateTimeSchema,
  periodSchema,
} from '../common.js';

const countSchema = z.number().int().nonnegative();

/**
 * This period's model-token allowance. `reserved` is held by answers still
 * streaming (atomic reserve/settle), so `remaining = limit - used - reserved`.
 * `limit` and `remaining` are null when the organization has no ceiling.
 */
export const quotaSchema = z.object({
  period: periodSchema,
  limit: countSchema.nullable(),
  used: countSchema,
  reserved: countSchema,
  remaining: countSchema.nullable(),
  resetsAt: isoDateTimeSchema,
});
export type Quota = z.infer<typeof quotaSchema>;

/** The signed-in user's active organization and their role in it. */
export const activeOrganizationSchema = z.object({
  id: idSchema,
  name: z.string(),
  slug: z.string().nullable(),
  /** Product access requires `confirmed`; `pending` shows the waiting room. */
  status: organizationStatusSchema,
  plan: planSchema,
  role: organizationRoleSchema,
  kind: organizationKindSchema.nullable(),
  createdAt: isoDateTimeSchema,
});
export type ActiveOrganization = z.infer<typeof activeOrganizationSchema>;

/**
 * `GET /v1/me` — read on every boot rather than remembered, because an
 * operator can confirm the organization at any moment.
 */
export const meSchema = z.object({
  user: z.object({
    id: idSchema,
    email: z.string().max(320).nullable(),
    fullName: z.string().nullable(),
    imageUrl: httpUrlSchema.nullable(),
  }),
  /** Null when the user has not created or joined an organization yet. */
  organization: activeOrganizationSchema.nullable(),
  quota: quotaSchema.nullable(),
  permissions: z.object({
    /** Console screens this user may open; every module for a super-admin. */
    consoleModules: z.array(consoleModuleSchema),
    isSuperAdmin: z.boolean(),
  }),
});
export type Me = z.infer<typeof meSchema>;

/** Sectors a vendor works in; `unknown` is a classification state, not a sector. */
export const vendorSectorSchema = tenderCategorySchema.exclude(['unknown']);
export type VendorSector = z.infer<typeof vendorSectorSchema>;

/** `PUT /v1/organization/profile` — replaces the whole profile. */
export const vendorProfileInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  kind: organizationKindSchema,
  country: countrySchema.nullable(),
  sectors: z.array(vendorSectorSchema).max(6),
  /** Countries the vendor has delivered in or can work in. */
  countries: z.array(countrySchema).max(100),
  capability: vendorCapabilitySchema,
});
export type VendorProfileInput = z.infer<typeof vendorProfileInputSchema>;

/**
 * `GET /v1/organization/profile` — what the organization declares about itself.
 * An absent capability key means "not declared", which yields `unknown`
 * verdicts rather than failures, so a partly filled profile is normal.
 */
export const vendorProfileSchema = vendorProfileInputSchema.extend({
  organizationId: idSchema,
  /** Null until the profile is first saved. */
  updatedAt: isoDateTimeSchema.nullable(),
});
export type VendorProfile = z.infer<typeof vendorProfileSchema>;

export const tokenUsagePeriodSchema = z.object({
  period: periodSchema,
  inputTokens: countSchema,
  outputTokens: countSchema,
  totalTokens: countSchema,
  requests: countSchema,
});
export type TokenUsagePeriod = z.infer<typeof tokenUsagePeriodSchema>;

/** `GET /v1/organization/usage` */
export const organizationUsageSchema = z.object({
  quota: quotaSchema,
  /** Newest period first, at most twelve. */
  history: z.array(tokenUsagePeriodSchema),
  /** The current period per member. */
  byMember: z.array(
    z.object({
      userId: idSchema,
      name: z.string().nullable(),
      requests: countSchema,
      totalTokens: countSchema,
    }),
  ),
});
export type OrganizationUsage = z.infer<typeof organizationUsageSchema>;
