import { companyKindSchema, countrySchema } from '@pintell/contracts';
import { z } from 'zod';

/** Bumped when the consent wording changes, so earlier consents can be told apart. */
export const VENDOR_DATA_CONSENT_VERSION = '2026-09';

/** The company onboarding form as submitted (FormData fields); a company is never `individual`. */
export const companyFormSchema = z.object({
  kind: companyKindSchema,
  country: countrySchema,
  consent: z.literal('on'),
});
export type CompanyForm = z.infer<typeof companyFormSchema>;

/** The expert onboarding form: the kind is fixed (`individual`) and the name is the person's. */
export const expertFormSchema = z.object({
  country: countrySchema,
  consent: z.literal('on'),
});
export type ExpertForm = z.infer<typeof expertFormSchema>;

export type OnboardingField = 'kind' | 'country' | 'consent';

/**
 * Why a submission was refused: not an administrator, a failure worth
 * retrying, or an active organization of the other account type.
 */
export type OnboardingErrorReason = 'admin_only' | 'failed' | 'other_account';

export type OnboardingResult =
  | { status: 'idle' }
  | { status: 'invalid'; fields: OnboardingField[] }
  | { status: 'error'; reason: OnboardingErrorReason };

/** The expert form's outcome: on success the client activates the new organization. */
export type ExpertOnboardingResult =
  OnboardingResult | { status: 'created'; organizationId: string };
