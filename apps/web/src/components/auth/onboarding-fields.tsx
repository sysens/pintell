'use client';

import { Checkbox, Label } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import type { CountryOption } from '@/lib/i18n/countries';
import type { OnboardingField } from '@/lib/onboarding/schema';
import { routes } from '@/lib/routes';

export const SELECT_CLASS =
  'border-input bg-background text-foreground h-10 w-full rounded-md border px-3 text-sm shadow-xs transition-[border-color,box-shadow] duration-150 ease-out outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20';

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

/** A native select of countries with its label, placeholder and error. */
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
      <select
        id="onboarding-country"
        name="country"
        required
        defaultValue={initial ?? ''}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId('country')}
        className={SELECT_CLASS}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {countries.map((country) => (
          <option key={country.value} value={country.value}>
            {country.label}
          </option>
        ))}
      </select>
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
