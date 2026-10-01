'use client';

import {
  CONSULTING_AUDIENCES,
  CONSULTING_SUBCATEGORIES,
  OPPORTUNITY_KINDS,
  SECTORS,
  TENDER_CATEGORIES,
} from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { OptionalSelect } from '@/features/expert-form/form-field';

import { CheckField, EnumSelect } from './choice-controls';
import { bindText, NoticeField, TextField, type FormBinding } from './controls';

/**
 * Opportunity kind, direction (Pintell's category, with sub-direction and audience for
 * consulting), procurement group and method, and sectors: Pintell's keys beside the
 * funder's own wording.
 */
export function ClassificationFields({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const tEnums = useTranslations('enums');
  const { draft, patch, problems } = form;

  return (
    <>
      <NoticeField label={t('field.opportunityKind')} problem={problems.get('opportunityKind')}>
        {(control) => (
          <EnumSelect
            control={control}
            value={draft.opportunityKind}
            options={OPPORTUNITY_KINDS.map((value) => ({
              value,
              label: tEnums(`opportunityKind.${value}`),
            }))}
            onChange={(opportunityKind) => {
              patch({ opportunityKind });
            }}
          />
        )}
      </NoticeField>
      <NoticeField
        label={t('field.category')}
        hint={t('hint.category')}
        problem={problems.get('category')}
      >
        {(control) => (
          <EnumSelect
            control={control}
            value={draft.category}
            options={TENDER_CATEGORIES.map((value) => ({
              value,
              label: value === 'unknown' ? t('option.classify') : tEnums(`category.${value}`),
            }))}
            onChange={(category) => {
              patch({ category });
            }}
          />
        )}
      </NoticeField>
      {draft.category === 'consulting' ? (
        <>
          <NoticeField label={t('field.subcategory')} problem={problems.get('subcategory')}>
            {(control) => (
              <OptionalSelect
                control={control}
                value={draft.subcategory}
                options={CONSULTING_SUBCATEGORIES.map((value) => ({
                  value,
                  label: tEnums(`subcategory.${value}`),
                }))}
                onChange={(subcategory) => {
                  patch({ subcategory });
                }}
              />
            )}
          </NoticeField>
          <NoticeField
            label={t('field.consultingAudience')}
            problem={problems.get('consultingAudience')}
          >
            {(control) => (
              <OptionalSelect
                control={control}
                value={draft.consultingAudience}
                options={CONSULTING_AUDIENCES.map((value) => ({
                  value,
                  label: tEnums(`audience.${value}`),
                }))}
                onChange={(consultingAudience) => {
                  patch({ consultingAudience });
                }}
              />
            )}
          </NoticeField>
        </>
      ) : null}
      <TextField
        label={t('field.procurementGroup')}
        maxLength={32}
        {...bindText(form, 'procurementGroup')}
      />
      <TextField
        label={t('field.procurementMethodCode')}
        mono
        maxLength={32}
        {...bindText(form, 'procurementMethodCode')}
      />
      <TextField
        label={t('field.procurementMethodName')}
        maxLength={255}
        className="sm:col-span-2"
        {...bindText(form, 'procurementMethodName')}
      />
      <fieldset className="flex min-w-0 flex-col gap-2 sm:col-span-2">
        <legend className="mb-1.5 text-sm leading-none font-medium">{t('field.sectors')}</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SECTORS.map((sector) => (
            <CheckField
              key={sector}
              label={tEnums(`sector.${sector}`)}
              checked={draft.sectors.includes(sector)}
              onChange={(checked) => {
                form.update((current) => ({
                  sectors: checked
                    ? SECTORS.filter((key) => key === sector || current.sectors.includes(key))
                    : current.sectors.filter((key) => key !== sector),
                }));
              }}
            />
          ))}
        </div>
      </fieldset>
      <TextField
        label={t('field.sectorLabels')}
        kind="lines"
        hint={t('hint.sectorLabels')}
        className="sm:col-span-2"
        {...bindText(form, 'sectorLabels')}
      />
    </>
  );
}
