import { auth, clerkClient, currentUser } from '@clerk/nextjs/server';
import {
  accountTypeSchema,
  companyKindSchema,
  partialOrganizationOnboardingSchema,
} from '@pintell/contracts';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AccountTypeChoice } from '@/components/auth/account-type-choice';
import { AuthShell } from '@/components/auth/auth-shell';
import {
  CompanyCreateStep,
  CompanyDetailsStep,
  ExpertStep,
} from '@/components/auth/onboarding-steps';
import { RegistrationProgress } from '@/components/auth/registration-progress';
import { resolveLocale } from '@/i18n/params';
import { requireSignedIn } from '@/lib/auth/require-member';
import { expertOrganizationName } from '@/lib/onboarding/registration';
import { onboardingState, onboardingStep } from '@/lib/onboarding/state';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/onboarding'>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The tab title names the step the visitor asked for (`?type=`), else the choice. */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webAuth' });
  const requested = accountTypeSchema.safeParse(first((await searchParams).type));
  const type = requested.success ? requested.data : null;
  return pageMetadata({
    locale,
    path: routes.onboarding,
    title:
      type === 'expert'
        ? t('expert.metaTitle')
        : type === 'company'
          ? t('onboarding.metaTitle')
          : t('accountType.metaTitle'),
    description: t('accountType.lead'),
    noIndex: true,
  });
}

/**
 * Onboarding (L-42): "company or expert?", then that account's details. A
 * company names its Clerk organization and declares its kind, country and
 * consent; an expert gives the country and consent, and the server creates the
 * one-person organization under their name. Either then waits for an operator;
 * until then its members cannot sign in (`/access-check`).
 */
export default async function OnboardingPage({ params, searchParams }: Props) {
  const locale = await resolveLocale(params);
  await requireSignedIn(routes.onboarding);
  const requested = accountTypeSchema.safeParse(first((await searchParams).type));
  const session = await auth({ treatPendingAsSignedOut: false });
  const orgId = session.orgId ?? null;
  const organization =
    orgId === null
      ? null
      : await (await clerkClient()).organizations.getOrganization({ organizationId: orgId });
  const step = onboardingStep(
    organization === null ? null : onboardingState(organization.publicMetadata),
    requested.success ? requested.data : null,
  );

  if (step === 'choice') {
    const t = await getTranslations('webAuth.accountType');
    return (
      <AuthShell
        title={t('title')}
        lead={t('lead')}
        progress={<RegistrationProgress current={2} />}
      >
        <AccountTypeChoice />
      </AuthShell>
    );
  }
  if (step === 'expert') {
    const t = await getTranslations('webAuth.expert');
    const user = await currentUser();
    const name = expertOrganizationName({
      fullName: user?.fullName ?? null,
      email: user?.primaryEmailAddress?.emailAddress ?? null,
    });
    return (
      <AuthShell
        title={t('title')}
        lead={t('lead')}
        progress={<RegistrationProgress current={2} accountType="expert" />}
      >
        <ExpertStep locale={locale} name={name} />
      </AuthShell>
    );
  }
  const t = await getTranslations('webAuth.onboarding');
  const stored = partialOrganizationOnboardingSchema.safeParse(organization?.publicMetadata ?? {});
  const kind = companyKindSchema.safeParse(stored.success ? stored.data.kind : undefined);
  return (
    <AuthShell
      title={t('title')}
      lead={t('lead')}
      progress={<RegistrationProgress current={2} accountType="company" />}
    >
      {step === 'company-details' && organization !== null ? (
        <CompanyDetailsStep
          locale={locale}
          name={organization.name}
          initial={{
            kind: kind.success ? kind.data : undefined,
            country: stored.success ? stored.data.country : undefined,
          }}
        />
      ) : (
        <CompanyCreateStep locale={locale} />
      )}
    </AuthShell>
  );
}
