import { z } from 'zod';

import { vendorCapabilitySchema } from '../../compliance/vendor-profile.js';
import { idSchema, isoDateTimeSchema } from '../common.js';

/** How the firm knows the partner (M3 §2, `jv_partners[].relationship`). */
export const PARTNER_RELATIONSHIPS = ['past_jv', 'prospective', 'subconsultant'] as const;
export const partnerRelationshipSchema = z.enum(PARTNER_RELATIONSHIPS);
export type PartnerRelationship = z.infer<typeof partnerRelationshipSchema>;

/** Enough for a firm's usual partners; the simulation reads one at a time. */
export const MAX_PARTNERS = 10;

/**
 * A firm the organization would bid with, described by the organization in
 * the same vocabulary as its own profile, so the engine can read a joint
 * venture of the two (M3 §4.5 "JV simulyatsiyasi"). Its facts are proven by
 * documents in the organization's own evidence store, or stay claims.
 */
export const partnerSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(200),
  country: z.string().min(1).max(100).nullable(),
  relationship: partnerRelationshipSchema,
  capability: vendorCapabilitySchema,
  updatedAt: isoDateTimeSchema,
});
export type Partner = z.infer<typeof partnerSchema>;

/** `GET /v1/organization/partners` — alphabetical. */
export const partnerListSchema = z.object({ items: z.array(partnerSchema) });
export type PartnerList = z.infer<typeof partnerListSchema>;

/** `POST /v1/organization/partners` and `PUT /v1/organization/partners/:id`. */
export const partnerInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  country: z.string().trim().min(1).max(100).nullable(),
  relationship: partnerRelationshipSchema,
  capability: vendorCapabilitySchema,
});
export type PartnerInput = z.infer<typeof partnerInputSchema>;
