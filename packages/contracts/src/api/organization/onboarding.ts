import { z } from 'zod';

import { type AccountType, accountTypeOf, accountTypeSchema } from '../../enums/account.js';
import { organizationKindSchema } from '../../enums/platform.js';
import { countrySchema, isoDateTimeSchema } from '../common.js';

/** Longest consent wording version the metadata carries (`2026-09`). */
const CONSENT_VERSION_MAX = 32;

const onboardingShape = {
  accountType: accountTypeSchema.optional(),
  kind: organizationKindSchema,
  country: countrySchema,
  /** When an administrator agreed to the organization's data being processed. */
  consentedAt: isoDateTimeSchema.optional(),
  /** Which wording of that consent they agreed to. */
  consentVersion: z.string().min(1).max(CONSENT_VERSION_MAX).optional(),
};

/**
 * What onboarding records in the Clerk organization's public metadata. Only
 * Pintell's servers write it (clients may read public metadata, never change
 * it). The API's Clerk mirror copies it into `organizations`, so the account
 * type, country and consent survive whatever happens to the web's own calls.
 *
 * Registrations made before account types carry `{ kind, country }` only; the
 * type then follows the kind. Keys this schema does not name are ignored.
 */
export const organizationOnboardingSchema = z
  .object(onboardingShape)
  .refine(
    (details) =>
      details.accountType === undefined || accountTypeOf(details.kind) === details.accountType,
    { message: 'The kind does not belong to the account type', path: ['kind'] },
  );
export type OrganizationOnboarding = z.infer<typeof organizationOnboardingSchema>;

/** The account type onboarding declared: stated outright, or implied by the kind. */
export function onboardingAccountType(details: OrganizationOnboarding): AccountType {
  return details.accountType ?? accountTypeOf(details.kind);
}

/**
 * Onboarding metadata as far as it goes: nothing is required, so a page can
 * read what an unfinished registration already chose (the account type before
 * the details are sent).
 */
export const partialOrganizationOnboardingSchema = z.object(onboardingShape).partial();
export type PartialOrganizationOnboarding = z.infer<typeof partialOrganizationOnboardingSchema>;
