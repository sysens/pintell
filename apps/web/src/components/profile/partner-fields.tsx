'use client';

import { PARTNER_RELATIONSHIPS, type ProfileSection } from '@pintell/contracts';
import { Input } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';

import { NativeSelect } from '@/components/market/native-select';
import type { CountryOption } from '@/lib/i18n/countries';
import type { PartnerFormValues } from '@/lib/profile/partner-form';
import { editorSections } from '@/lib/profile/sections';

import { CollectionEditor } from './collection-editor';
import { ScalarGrid } from './profile-scalars';
import { useSectionTitle } from './profile-sections';

/** Keeps the partner editor's element ids apart from the profile's on the same page. */
export const PARTNER_ANCHOR_PREFIX = 'partner-';

/** What a joint venture is most often measured on: open from the start. */
const OPEN_SECTIONS: ReadonlySet<ProfileSection> = new Set(['financials', 'projects']);

const labelClass = 'text-foreground text-sm font-medium';

/**
 * A JV partner's form (M3 section H): who it is and how the firm knows it,
 * then its capability in the company profile's own sections and widgets, so
 * the simulation reads the partner exactly as it reads the firm. Sections
 * fold to keep the dialog short; `expanded` opens them all, so a refused
 * field is never hidden in a closed one.
 */
export function PartnerFields({
  countries,
  disabled,
  expanded,
}: {
  countries: readonly CountryOption[];
  disabled: boolean;
  expanded: boolean;
}) {
  const t = useTranslations('webProfile.partners');
  const sectionTitle = useSectionTitle();
  const { register, formState } = useFormContext<PartnerFormValues>();
  const id = (field: string): string => `${PARTNER_ANCHOR_PREFIX}${field}`;
  const country = formState.defaultValues?.country ?? '';
  return (
    <div className="@container flex flex-col gap-5">
      <fieldset disabled={disabled} className="grid gap-4 @2xl:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={id('name')} className={labelClass}>
            {t('form.name')}
          </label>
          <Input
            id={id('name')}
            {...register('name')}
            maxLength={200}
            aria-invalid={formState.errors.name !== undefined}
          />
          {formState.errors.name === undefined ? null : (
            <p className="text-destructive-foreground text-xs">{t('form.nameRequired')}</p>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={id('country')} className={labelClass}>
            {t('form.country')}
          </label>
          <NativeSelect wrapperClassName="w-full" id={id('country')} {...register('country')}>
            <option value="">{t('form.countryPlaceholder')}</option>
            {/* A country stored outside the list (another client's spelling) stays choosable. */}
            {country === '' || countries.some((option) => option.value === country) ? null : (
              <option value={country}>{country}</option>
            )}
            {countries.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={id('relationship')} className={labelClass}>
            {t('form.relationship')}
          </label>
          <NativeSelect
            wrapperClassName="w-full"
            id={id('relationship')}
            {...register('relationship')}
          >
            {PARTNER_RELATIONSHIPS.map((relationship) => (
              <option key={relationship} value={relationship}>
                {t(`relationship.${relationship}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </fieldset>
      <div className="flex flex-col gap-0.5 border-t pt-4">
        <h3 className="text-heading text-sm font-semibold">{t('form.capability')}</h3>
        <p className="text-muted-foreground text-xs">{t('form.capabilityLead')}</p>
      </div>
      {editorSections('company').map((entry) =>
        entry.section === null ? null : (
          <details
            key={entry.id}
            id={`${PARTNER_ANCHOR_PREFIX}${entry.id}`}
            open={expanded || OPEN_SECTIONS.has(entry.section)}
            className="group rounded-lg border"
          >
            <summary className="text-heading hover:bg-muted/50 cursor-pointer rounded-lg px-3 py-2.5 text-sm font-semibold group-open:rounded-b-none">
              {sectionTitle(entry.section)}
            </summary>
            <div className="flex flex-col gap-5 border-t p-3 sm:p-4">
              {entry.scalars.length === 0 ? null : (
                <ScalarGrid
                  specs={entry.scalars}
                  accountType="company"
                  disabled={disabled}
                  anchorPrefix={PARTNER_ANCHOR_PREFIX}
                />
              )}
              {entry.collections.map((spec) => (
                <CollectionEditor
                  key={spec.entity}
                  spec={spec}
                  accountType="company"
                  disabled={disabled}
                  embedded
                  anchorPrefix={PARTNER_ANCHOR_PREFIX}
                />
              ))}
            </div>
          </details>
        ),
      )}
    </div>
  );
}
