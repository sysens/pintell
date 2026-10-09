import {
  type AccountType,
  accountTypeOf,
  onboardingAccountType,
  organizationOnboardingSchema,
  partialOrganizationOnboardingSchema,
} from '@pintell/contracts';

/** Where a registration stands, as the Clerk organization's public metadata records it. */
export interface OnboardingState {
  /** Chosen or implied account type; null before anything was recorded. */
  accountType: AccountType | null;
  /**
   * Whether the details are complete for that type (kind, country and, for a
   * registration made since account types, the consent). Until then an
   * unconfirmed organization is still being registered.
   */
  submitted: boolean;
}

/**
 * Reads onboarding metadata. Registrations from before account types carry
 * `{ kind, country }` only and still count as submitted companies.
 */
export function onboardingState(metadata: object | null | undefined): OnboardingState {
  const full = organizationOnboardingSchema.safeParse(metadata ?? {});
  if (full.success) {
    const accountType = onboardingAccountType(full.data);
    const consented = full.data.accountType === undefined || full.data.consentedAt !== undefined;
    return { accountType, submitted: consented };
  }
  const partial = partialOrganizationOnboardingSchema.safeParse(metadata ?? {});
  if (!partial.success) {
    return { accountType: null, submitted: false };
  }
  const { accountType, kind } = partial.data;
  return {
    accountType: accountType ?? (kind === undefined ? null : accountTypeOf(kind)),
    submitted: false,
  };
}

/**
 * Whether the company step may write its details on the active organization:
 * never on an expert account (it stays an expert), and never once they were
 * submitted. An operator reviews, or has already confirmed, what was sent; the
 * page hiding the step does not stop a stale form or a hand-made request.
 */
export function companyDetailsWrite(
  state: OnboardingState,
): 'allowed' | 'other_account' | 'submitted' {
  if (state.accountType === 'expert') {
    return 'other_account';
  }
  return state.submitted ? 'submitted' : 'allowed';
}

/** What the onboarding page shows. */
export type OnboardingStep = 'choice' | 'company-create' | 'company-details' | 'expert';

/**
 * The onboarding step for the session's active organization (null when none)
 * and the account type the visitor asked for (`?type=`). An unfinished company
 * registration is finished first; otherwise the chosen type registers a new
 * account, and without a choice the visitor is asked "company or expert?".
 */
export function onboardingStep(
  active: OnboardingState | null,
  requested: AccountType | null,
): OnboardingStep {
  if (active !== null && !active.submitted && active.accountType !== 'expert') {
    return 'company-details';
  }
  if (requested === 'company') {
    return 'company-create';
  }
  return requested === 'expert' ? 'expert' : 'choice';
}

/**
 * The account type of the active organization in the browser, from the
 * metadata Clerk hands the client; a company until onboarding says otherwise.
 */
export function accountTypeOfMetadata(metadata: object | null | undefined): AccountType {
  return onboardingState(metadata).accountType ?? 'company';
}
