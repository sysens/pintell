import { CreateOrganization } from '@clerk/nextjs';
import { type CompanyKind, companyKindSchema } from '@pintell/contracts';
import { getMessages, type Locale } from '@pintell/i18n';
import { ArrowLeftIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { createExpertAccount, saveOrganizationDetails } from '@/app/[locale]/onboarding/actions';
import { SectionCard } from '@/components/common/section-card';
import { Link } from '@/i18n/navigation';
import { withLocale } from '@/i18n/locale-path';
import { countryOptions } from '@/lib/i18n/countries';
import { routes } from '@/lib/routes';

import { ExpertOnboardingForm } from './expert-onboarding-form';
import { OnboardingForm } from './onboarding-form';

/** A company is a firm or a contractor; `individual` is the expert account. */
const COMPANY_KINDS: readonly CompanyKind[] = companyKindSchema.options;

/** Back to "company or expert?", while no account has been created yet. */
async function ChangeTypeLink() {
  const t = await getTranslations('webAuth.accountType');
  return (
    <Link
      href={routes.onboarding}
      className="text-foreground decoration-border-strong hover:decoration-foreground flex w-fit items-center gap-1.5 text-sm font-medium underline underline-offset-4"
    >
      <ArrowLeftIcon aria-hidden="true" className="size-4" />
      {t('change')}
    </Link>
  );
}

/** Company, step one: Clerk creates the organization under its legal name. */
export async function CompanyCreateStep({ locale }: { locale: Locale }) {
  const t = await getTranslations('webAuth.onboarding');
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex w-full max-w-md flex-col gap-3">
        <ChangeTypeLink />
        <h2 className="text-lg">{t('stepCreate')}</h2>
        <p className="text-muted-foreground text-sm">{t('createHint')}</p>
      </div>
      <CreateOrganization
        routing="hash"
        skipInvitationScreen
        afterCreateOrganizationUrl={withLocale(routes.onboarding, locale)}
      />
    </div>
  );
}

/** Company, step two: its kind (firm or contractor), country and the consent. */
export async function CompanyDetailsStep({
  locale,
  name,
  initial,
}: {
  locale: Locale;
  name: string;
  initial: { kind: CompanyKind | undefined; country: string | undefined };
}) {
  const t = await getTranslations('webAuth.onboarding');
  const { enums } = getMessages(locale);
  return (
    <SectionCard title={t('detailsTitle', { name })} className="w-full max-w-md">
      <OnboardingForm
        action={saveOrganizationDetails.bind(null, locale)}
        kinds={COMPANY_KINDS.map((kind) => ({ value: kind, label: enums.organizationKind[kind] }))}
        countries={countryOptions(locale)}
        initial={initial}
      />
    </SectionCard>
  );
}

/** Expert: no organization to name; the country and the consent, under the person's name. */
export async function ExpertStep({ locale, name }: { locale: Locale; name: string }) {
  const t = await getTranslations('webAuth.expert');
  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <ChangeTypeLink />
      <SectionCard title={t('detailsTitle')} className="w-full">
        <ExpertOnboardingForm
          action={createExpertAccount.bind(null, locale)}
          countries={countryOptions(locale)}
          name={name}
        />
      </SectionCard>
    </div>
  );
}
