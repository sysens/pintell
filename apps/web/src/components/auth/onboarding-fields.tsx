'use client';

import { Checkbox, Label, SelectField } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import type { CountryOption } from '@/lib/i18n/countries';
import type { OnboardingField } from '@/lib/onboarding/schema';
import { routes } from '@/lib/routes';

function errorId(field: OnboardingField): string {
  return `onboarding-${field}-error`;
}

/** The message under an invalid field, referenced by the field's `aria-describedby`. */
export function FieldError({ field, message }: { field: OnboardingField; message: string | null }) {
  return message === null ? null : (
    <p id={errorId(field)} className="text-destructive text-xs">
      {message}
    </p>
  );
}

/** A select of countries, submitted with the form as `country`, with its label, placeholder and error. */
export function CountrySelect({
  label,
  placeholder,
  countries,
  initial,
  error,
}: {
  label: string;
  placeholder: string;
  countries: readonly CountryOption[];
  initial: string | undefined;
  error: string | null;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="onboarding-country">{label}</Label>
      <SelectField
        id="onboarding-country"
        name="country"
        required
        defaultValue={initial ?? ''}
        invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId('country')}
        options={countries}
        placeholder={placeholder}
        size="lg"
      />
      <FieldError field="country" message={error} />
    </div>
  );
}

/** The data-processing consent, required, with a link to the privacy notice. */
export function ConsentCheckbox({ label, error }: { label: ReactNode; error: string | null }) {
  const t = useTranslations('webAuth.onboarding');
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-2">
        <Checkbox
          id="onboarding-consent"
          name="consent"
          required
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId('consent')}
          className="mt-0.5"
        />
        <Label htmlFor="onboarding-consent" className="leading-snug font-normal">
          {label}
        </Label>
      </div>
      <FieldError field="consent" message={error} />
      <Link
        href={routes.privacy}
        className="text-foreground decoration-border-strong hover:decoration-foreground w-fit text-xs font-medium underline underline-offset-4"
      >
        {t('privacy')}
      </Link>
    </div>
  );
}
