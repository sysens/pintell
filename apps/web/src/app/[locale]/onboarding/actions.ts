'use server';

import { auth } from '@clerk/nextjs/server';
import { ensureError } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { unstable_rethrow } from 'next/navigation';

import { redirect } from '@/i18n/navigation';
import { reportDegradation } from '@/lib/observability';
import {
  clerkRegistrationPort,
  organizationMetadata,
  saveCompanyOnboarding,
} from '@/lib/onboarding/clerk-port';
import {
  companyOnboarding,
  parseCompanyForm,
  parseExpertForm,
  registerExpert,
} from '@/lib/onboarding/registration';
import type { ExpertOnboardingResult, OnboardingResult } from '@/lib/onboarding/schema';
import { companyDetailsWrite, onboardingState } from '@/lib/onboarding/state';
import { routes } from '@/lib/routes';

/**
 * Company onboarding, step two: the kind (a firm or a contractor, never an
 * individual), the country and the administrator's consent, recorded on the
 * Clerk organization. The API copies that record into its own tables from
 * Clerk (the webhook, or the member's next request), so the account type never
 * depends on a second call from here succeeding. Only an administrator may
 * submit, and only once: details already sent for review are never rewritten.
 * The visitor then goes through the access check, which signs them out until
 * an operator confirms the organization.
 */
export async function saveOrganizationDetails(
  locale: Locale,
  _previous: OnboardingResult,
  form: FormData,
): Promise<OnboardingResult> {
  const parsed = parseCompanyForm(form);
  if (!parsed.ok) {
    return { status: 'invalid', fields: parsed.fields };
  }
  const session = await auth({ treatPendingAsSignedOut: false });
  if (!session.isAuthenticated) {
    return redirect({ href: routes.signIn, locale });
  }
  const { userId, orgId } = session;
  if (orgId === undefined) {
    return redirect({ href: routes.onboarding, locale });
  }
  if (!session.has({ role: 'org:admin' })) {
    return { status: 'error', reason: 'admin_only' };
  }
  try {
    const write = companyDetailsWrite(onboardingState(await organizationMetadata(orgId)));
    if (write === 'other_account') {
      return { status: 'error', reason: 'other_account' };
    }
    if (write === 'submitted') {
      // Already with an operator, or confirmed: the access check says which.
      return redirect({ href: routes.accessCheck, locale });
    }
    const now = new Date();
    await saveCompanyOnboarding({
      organizationId: orgId,
      userId,
      onboarding: companyOnboarding(parsed.form.kind, parsed.form.country, now),
      acceptedAt: now.toISOString(),
    });
  } catch (caught) {
    unstable_rethrow(caught);
    reportDegradation('onboarding.clerk', ensureError(caught));
    return { status: 'error', reason: 'failed' };
  }
  return redirect({ href: routes.accessCheck, locale });
}

/**
 * Expert onboarding: creates the person's one-member organization on the
 * server (named after them, kind `individual`, capped at one membership) with
 * the country and the consent recorded on it. The browser then makes it the
 * active organization and continues to the access check.
 */
export async function createExpertAccount(
  locale: Locale,
  _previous: ExpertOnboardingResult,
  form: FormData,
): Promise<ExpertOnboardingResult> {
  const parsed = parseExpertForm(form);
  if (!parsed.ok) {
    return { status: 'invalid', fields: parsed.fields };
  }
  const session = await auth({ treatPendingAsSignedOut: false });
  if (!session.isAuthenticated) {
    return redirect({ href: routes.signIn, locale });
  }
  try {
    return await registerExpert(await clerkRegistrationPort(), {
      userId: session.userId,
      form: parsed.form,
      now: new Date(),
    });
  } catch (caught) {
    unstable_rethrow(caught);
    reportDegradation('onboarding.expert', ensureError(caught));
    return { status: 'error', reason: 'failed' };
  }
}
