'use client';

import {
  ACCOUNT_KINDS,
  type AccountType,
  TENDER_CATEGORIES,
  type VendorSector,
} from '@pintell/contracts';
import { Checkbox, Input, SelectField } from '@pintell/ui';
import { Building2Icon, UserRoundIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Controller, useFormContext } from 'react-hook-form';

import { DetailSection } from '@/components/market/detail-section';
import type { CountryOption } from '@/lib/i18n/countries';
import type { ProfileFormValues } from '@/lib/profile/form';
import { PROFILE_SECTION_IDS } from '@/lib/profile/sections';

const SECTORS = TENDER_CATEGORIES.filter(
  (category): category is VendorSector => category !== 'unknown',
);
const MAX_SECTORS = 6;

const labelClass = 'text-foreground text-sm font-medium';

function toggled<T>(values: readonly T[], value: T, on: boolean): T[] {
  return on ? [...values, value] : values.filter((item) => item !== value);
}

interface BasicsLabels {
  title: string;
  name: string;
  nameRequired: string;
  kind: string;
  country: string;
  sectors: string;
  countries: (count: number) => string;
}

/** The section's wording: an organization's, or a person's for an expert. */
function useBasicsLabels(accountType: AccountType): BasicsLabels {
  const company = useTranslations('webProfile.basics');
  const person = useTranslations('webProfile.expert.basics');
  if (accountType === 'expert') {
    return {
      title: person('title'),
      name: person('name'),
      nameRequired: person('nameRequired'),
      kind: person('kind'),
      country: person('country'),
      sectors: person('sectors', { max: MAX_SECTORS }),
      countries: (count) => person('countries', { count }),
    };
  }
  return {
    title: company('title'),
    name: company('name'),
    nameRequired: company('nameRequired'),
    kind: company('kind'),
    country: company('country'),
    sectors: company('sectors', { max: MAX_SECTORS }),
    countries: (count) => company('countries', { count }),
  };
}

/**
 * Who the account is: a company's name, kind (firm or contractor), country of
 * registration, sectors and countries of work; an expert's full name, country
 * of residence, sectors and countries. An expert's kind is fixed (an
 * individual consultant), so it is stated rather than offered.
 */
export function ProfileBasics({
  accountType,
  countries,
  disabled,
}: {
  accountType: AccountType;
  countries: readonly CountryOption[];
  disabled: boolean;
}) {
  const t = useTranslations('webProfile.basics');
  const labels = useBasicsLabels(accountType);
  const enums = useTranslations('enums');
  const { register, control, formState } = useFormContext<ProfileFormValues>();
  const [filter, setFilter] = useState('');
  const visible = useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase();
    return needle === ''
      ? countries
      : countries.filter((country) => country.label.toLocaleLowerCase().includes(needle));
  }, [countries, filter]);
  const Icon = accountType === 'expert' ? UserRoundIcon : Building2Icon;

  return (
    <DetailSection
      id={PROFILE_SECTION_IDS.basics}
      title={labels.title}
      icon={<Icon aria-hidden="true" />}
    >
      <fieldset disabled={disabled} className="grid gap-4 @2xl:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="profile-name" className={labelClass}>
            {labels.name}
          </label>
          <Input
            id="profile-name"
            {...register('name')}
            maxLength={200}
            aria-invalid={formState.errors.name !== undefined}
          />
          {formState.errors.name === undefined ? null : (
            <p className="text-destructive-foreground text-xs">{labels.nameRequired}</p>
          )}
        </div>
        {accountType === 'expert' ? (
          <div className="flex flex-col gap-1">
            <span className={labelClass}>{labels.kind}</span>
            <p className="bg-muted/40 flex h-10 items-center rounded-md border px-3 text-sm">
              {enums('accountType.expert')}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            <label htmlFor="profile-kind" className={labelClass}>
              {labels.kind}
            </label>
            <Controller
              control={control}
              name="kind"
              render={({ field }) => (
                <SelectField
                  id="profile-kind"
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={ACCOUNT_KINDS.company.map((kind) => ({
                    value: kind,
                    label: enums(`organizationKind.${kind}`),
                  }))}
                  emptyLabel={t('kindPlaceholder')}
                  invalid={formState.errors.kind !== undefined}
                />
              )}
            />
            {formState.errors.kind === undefined ? null : (
              <p className="text-destructive-foreground text-xs">{t('kindRequired')}</p>
            )}
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label htmlFor="profile-country" className={labelClass}>
            {labels.country}
          </label>
          <Controller
            control={control}
            name="country"
            render={({ field }) => (
              <SelectField
                id="profile-country"
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={countries}
                emptyLabel={t('countryPlaceholder')}
              />
            )}
          />
        </div>
        <Controller
          control={control}
          name="sectors"
          render={({ field }) => (
            <fieldset className="flex flex-col gap-1.5 @2xl:col-span-2">
              <legend className={`${labelClass} pb-1.5`}>{labels.sectors}</legend>
              <div className="grid gap-1.5 @lg:grid-cols-2 @3xl:grid-cols-3">
                {SECTORS.map((sector) => (
                  <label key={sector} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={field.value.includes(sector)}
                      disabled={
                        disabled ||
                        (!field.value.includes(sector) && field.value.length >= MAX_SECTORS)
                      }
                      onCheckedChange={(state) => {
                        field.onChange(toggled(field.value, sector, state === true));
                      }}
                    />
                    {enums(`category.${sector}`)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        />
        <Controller
          control={control}
          name="countries"
          render={({ field }) => (
            <fieldset className="flex flex-col gap-1.5 @2xl:col-span-2">
              <legend className={`${labelClass} pb-1.5`}>
                {labels.countries(field.value.length)}
              </legend>
              <Input
                type="search"
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value);
                }}
                placeholder={t('countriesFilter')}
                aria-label={t('countriesFilter')}
                className="h-8 text-xs"
              />
              <div className="bg-muted/30 grid max-h-56 gap-1 overflow-y-auto rounded-md border p-2 @lg:grid-cols-2 @3xl:grid-cols-3">
                {visible.map((country) => (
                  <label key={country.value} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={field.value.includes(country.value)}
                      onCheckedChange={(state) => {
                        field.onChange(toggled(field.value, country.value, state === true));
                      }}
                    />
                    {country.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        />
      </fieldset>
    </DetailSection>
  );
}
