import { auth, clerkClient } from '@clerk/nextjs/server';
import { ApiRequestError } from '@pintell/api-client';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AuthShell } from '@/components/auth/auth-shell';
import { RegistrationProgress } from '@/components/auth/registration-progress';
import { ReviewExit } from '@/components/auth/review-exit';
import { redirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import {
  accessCheckPath,
  localizedHref,
  reviewSignInPath,
  safeReturnTo,
} from '@/lib/auth/member-routes';
import { getViewerAccess } from '@/lib/auth/require-member';
import { settle } from '@/lib/observability';
import { onboardingState, type OnboardingState } from '@/lib/onboarding/state';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/access-check'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webAuth.review' });
  return pageMetadata({
    locale,
    path: routes.accessCheck,
    title: t('metaTitle'),
    description: t('pendingBody'),
    noIndex: true,
  });
}

/**
 * The active organization's registration as its Clerk metadata records it:
 * the account type, and whether that type's details are complete (a company's
 * kind, country and consent; an expert's country and consent). Until then an
 * unconfirmed organization is still being registered, and its administrator
 * stays signed in to finish.
 */
async function activeRegistration(): Promise<OnboardingState | null> {
  const session = await auth({ treatPendingAsSignedOut: false });
  const orgId = session.orgId ?? null;
  if (orgId === null) {
    return null;
  }
  const organization = await (
    await clerkClient()
  ).organizations.getOrganization({
    organizationId: orgId,
  });
  return onboardingState(organization.publicMetadata);
}

/** Organizations one person may belong to; far more than anyone has. */
const MEMBERSHIP_PAGE = 100;

/**
 * The user's organizations besides the active one. Access follows the active
 * organization only, and expert registration (or the header's switcher) makes
 * an unconfirmed one active while the user may still belong to a confirmed
 * company. When Clerk cannot list them the page signs out as it always did.
 */
async function otherMemberships(): Promise<string[]> {
  const session = await auth({ treatPendingAsSignedOut: false });
  if (!session.isAuthenticated) {
    return [];
  }
  const page = await settle(
    'access-check.memberships',
    (await clerkClient()).users.getOrganizationMembershipList({
      userId: session.userId,
      limit: MEMBERSHIP_PAGE,
    }),
  );
  return (page?.data ?? [])
    .map(({ organization }) => organization.id)
    .filter((id) => id !== session.orgId);
}

/**
 * Where every sign-in lands before the page it was for. A confirmed member
 * goes on to `redirect_url`; a registration in progress back to onboarding; a
 * member of a pending or rejected organization is offered a confirmed one they
 * also belong to, or else signed out and sent to the sign-in page, which says
 * the organization is not confirmed yet.
 */
export default async function AccessCheckPage({
  params,
  searchParams,
}: PageProps<'/[locale]/access-check'>) {
  const locale = await resolveLocale(params);
  const returnTo = safeReturnTo((await searchParams).redirect_url, locale);
  const access = await getViewerAccess(locale);
  switch (access.kind) {
    case 'member':
      return redirect(localizedHref(returnTo, locale));
    case 'sign-in': {
      const query = new URLSearchParams({ redirect_url: returnTo });
      return redirect({ href: `${routes.signIn}?${query.toString()}`, locale });
    }
    case 'onboarding':
      return redirect({ href: routes.onboarding, locale });
    case 'error':
      throw new ApiRequestError({
        code: access.code,
        status: 0,
        message: 'The membership of the signed-in user could not be verified',
      });
    case 'review':
      break;
  }
  const [registration, alternatives] = await Promise.all([
    activeRegistration(),
    otherMemberships(),
  ]);
  if (access.state === 'pending' && registration?.submitted !== true) {
    return redirect({ href: routes.onboarding, locale });
  }
  const accountType = registration?.accountType ?? 'company';
  const t = await getTranslations('webAuth.review');
  const { state } = access;
  return (
    <AuthShell
      title={t(accountType === 'expert' ? `expert.${state}Title` : `${state}Title`)}
      lead={t(accountType === 'expert' ? `expert.${state}Body` : `${state}Body`)}
      progress={<RegistrationProgress current={3} accountType={accountType} />}
    >
      <ReviewExit
        alternatives={alternatives}
        signInUrl={reviewSignInPath(locale, state, returnTo, accountType)}
        continueUrl={accessCheckPath(locale, returnTo)}
      />
    </AuthShell>
  );
}
