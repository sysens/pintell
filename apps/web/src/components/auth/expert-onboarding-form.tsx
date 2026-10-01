'use client';

import { useClerk } from '@clerk/nextjs';
import { Button } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useEffect, useRef, useState } from 'react';

import { useRouter } from '@/i18n/navigation';
import type { CountryOption } from '@/lib/i18n/countries';
import type { ExpertOnboardingResult, OnboardingField } from '@/lib/onboarding/schema';
import { routes } from '@/lib/routes';

import { ConsentCheckbox, CountrySelect } from './onboarding-fields';

export interface ExpertOnboardingFormProps {
  action: (previous: ExpertOnboardingResult, form: FormData) => Promise<ExpertOnboardingResult>;
  countries: readonly CountryOption[];
  /** The name the account will carry (the person's own). */
  name: string;
}

/**
 * The expert's registration: no organization to name, only the country and the
 * consent. The server creates the one-person account; this form then makes it
 * the session's active organization and continues to the access check.
 */
export function ExpertOnboardingForm({ action, countries, name }: ExpertOnboardingFormProps) {
  const t = useTranslations('webAuth.expert');
  const onboarding = useTranslations('webAuth.onboarding');
  const { setActive } = useClerk();
  const router = useRouter();
  const [result, submit, pending] = useActionState(action, { status: 'idle' });
  const [activationFailed, setActivationFailed] = useState(false);
  // Each answer is activated once, even when an effect runs twice (Strict Mode);
  // a retry after a failed switch is a new answer for the same account.
  const activated = useRef<ExpertOnboardingResult | null>(null);

  const created = result.status === 'created' ? result.organizationId : null;
  useEffect(() => {
    if (result.status !== 'created' || activated.current === result) {
      return;
    }
    activated.current = result;
    setActive({ organization: result.organizationId })
      .then(() => {
        router.replace(routes.accessCheck);
      })
      .catch(() => {
        setActivationFailed(true);
      });
  }, [result, setActive, router]);

  const messages: Record<OnboardingField, string> = {
    kind: onboarding('kindRequired'),
    country: t('countryRequired'),
    consent: onboarding('consentRequired'),
  };
  const error = (field: OnboardingField): string | null =>
    result.status === 'invalid' && result.fields.includes(field) ? messages[field] : null;
  const failure = activationFailed || result.status === 'error' ? t('failed') : null;
  const busy = pending || (created !== null && !activationFailed);
  return (
    <form
      action={(form) => {
        setActivationFailed(false);
        submit(form);
      }}
      className="flex flex-col gap-5"
      noValidate
    >
      <p className="text-muted-foreground text-sm">{t('nameHint', { name })}</p>
      <CountrySelect
        label={t('country')}
        placeholder={onboarding('countryPlaceholder')}
        countries={countries}
        initial={undefined}
        error={error('country')}
      />
      <ConsentCheckbox label={t('consent')} error={error('consent')} />
      {failure === null ? null : (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-fit">
        {created !== null && !activationFailed
          ? t('activating')
          : pending
            ? onboarding('saving')
            : t('submit')}
      </Button>
    </form>
  );
}
