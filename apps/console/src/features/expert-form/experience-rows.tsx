'use client';

import { Input } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { newExperience, type ExperienceDraft } from './draft';
import { Field } from './form-field';
import { RichTextField } from './rich-text-field';
import { RowList, type RowSectionProps } from './row-list';
import { TermPicker } from './term-picker';

/** Work experience rows: company, job title, region, dates and a rich-text description. */
export function ExperienceRows({ rows, onChange, problems }: RowSectionProps<ExperienceDraft>) {
  const t = useTranslations('consoleExpertForm');
  return (
    <RowList
      rows={rows}
      onChange={onChange}
      problems={problems}
      listProblem={problems.fields.experiences}
      create={newExperience}
      labels={{
        add: t('row.add.experience'),
        empty: t('row.empty.experience'),
        row: (index) => t('row.label.experience', { index }),
      }}
      renderRow={(row, set, rowProblems) => {
        const { fields } = rowProblems;
        // An experience needs a company, a job title or a description: mark all three.
        const incomplete = rowProblems.row?.code === 'incompleteExperience';
        return (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t('field.company')} problem={fields.companyId}>
              {(control) => (
                <TermPicker
                  kind="organization"
                  id={control.id}
                  labelledBy={control.labelId}
                  describedBy={control.describedBy}
                  invalid={control.invalid || incomplete}
                  value={row.company}
                  onChange={(company) => {
                    set({ company });
                  }}
                />
              )}
            </Field>
            <Field label={t('field.jobTitle')} problem={fields.jobTitleId}>
              {(control) => (
                <TermPicker
                  kind="job"
                  id={control.id}
                  labelledBy={control.labelId}
                  describedBy={control.describedBy}
                  invalid={control.invalid || incomplete}
                  value={row.jobTitle}
                  onChange={(jobTitle) => {
                    set({ jobTitle });
                  }}
                />
              )}
            </Field>
            <Field label={t('field.region')} problem={fields.regionId}>
              {(control) => (
                <TermPicker
                  kind="region"
                  id={control.id}
                  labelledBy={control.labelId}
                  describedBy={control.describedBy}
                  invalid={control.invalid}
                  value={row.region}
                  onChange={(region) => {
                    set({ region });
                  }}
                />
              )}
            </Field>
            <Field label={t('field.startDate')} problem={fields.startDate}>
              {(control) => (
                <Input
                  type="date"
                  id={control.id}
                  aria-describedby={control.describedBy}
                  aria-invalid={control.invalid || undefined}
                  value={row.startDate}
                  onChange={(event) => {
                    set({ startDate: event.target.value });
                  }}
                />
              )}
            </Field>
            <Field label={t('field.endDate')} hint={t('hint.endDate')} problem={fields.endDate}>
              {(control) => (
                <Input
                  type="date"
                  id={control.id}
                  aria-describedby={control.describedBy}
                  aria-invalid={control.invalid || undefined}
                  value={row.endDate}
                  onChange={(event) => {
                    set({ endDate: event.target.value });
                  }}
                />
              )}
            </Field>
            <Field
              label={t('field.information')}
              problem={fields.informationHtml}
              className="sm:col-span-2 lg:col-span-3"
            >
              {(control) => (
                <RichTextField
                  value={row.informationHtml}
                  labelledBy={control.labelId}
                  describedBy={control.describedBy}
                  invalid={control.invalid || incomplete}
                  onChange={(informationHtml) => {
                    set({ informationHtml });
                  }}
                />
              )}
            </Field>
          </div>
        );
      }}
    />
  );
}
