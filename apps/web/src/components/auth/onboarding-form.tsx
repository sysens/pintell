'use client';

import type { CompanyKind } from '@pintell/contracts';
import { Button, Label } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useActionState } from 'react';

import type { CountryOption } from '@/lib/i18n/countries';
import type { OnboardingField, OnboardingResult } from '@/lib/onboarding/schema';

import { ConsentCheckbox, CountrySelect, FieldError, SELECT_CLASS } from './onboarding-fields';

export interface OnboardingFormProps {
  action: (previous: OnboardingResult, form: FormData) => Promise<OnboardingResult>;
  /** The company kinds: a firm or a contractor, never an individual consultant. */
  kinds: readonly { value: CompanyKind; label: string }[];
  countries: readonly CountryOption[];
  initial: { kind: CompanyKind | undefined; country: string | undefined };
}

/** A company's type, country and the data-processing confirmation, sent for review. */
export function OnboardingForm({ action, kinds, countries, initial }: OnboardingFormProps) {
  const t = useTranslations('webAuth.onboarding');
  const expert = useTranslations('webAuth.expert');
  const [result, submit, pending] = useActionState(action, { status: 'idle' });
  const messages: Record<OnboardingField, string> = {
    kind: t('kindRequired'),
    country: t('countryRequired'),
    consent: t('consentRequired'),
  };
  const error = (field: OnboardingField): string | null =>
    result.status === 'invalid' && result.fields.includes(field) ? messages[field] : null;
  const failure =
    result.status !== 'error'
      ? null
      : result.reason === 'admin_only'
        ? t('adminOnly')
        : result.reason === 'other_account'
          ? expert('otherAccount')
          : t('failed');
  return (
    <form action={submit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="onboarding-kind">{t('kind')}</Label>
        <select
          id="onboarding-kind"
          name="kind"
          required
          defaultValue={initial.kind ?? ''}
          aria-invalid={error('kind') !== null}
          aria-describedby={error('kind') === null ? undefined : 'onboarding-kind-error'}
          className={SELECT_CLASS}
        >
          <option value="" disabled>
            {t('kind')}
          </option>
          {kinds.map((kind) => (
            <option key={kind.value} value={kind.value}>
              {kind.label}
            </option>
          ))}
        </select>
        <FieldError field="kind" message={error('kind')} />
      </div>
      <CountrySelect
        label={t('country')}
        placeholder={t('countryPlaceholder')}
        countries={countries}
        initial={initial.country}
        error={error('country')}
      />
      <ConsentCheckbox label={t('consent')} error={error('consent')} />
      {failure === null ? null : (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-fit">
        {pending ? t('saving') : t('submit')}
      </Button>
    </form>
  );
}
