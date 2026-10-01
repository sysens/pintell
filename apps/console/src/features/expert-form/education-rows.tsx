'use client';

import { DEGREES } from '@pintell/contracts';
import { Input, Textarea } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { newEducation, type EducationDraft } from './draft';
import { Field, OptionalSelect } from './form-field';
import { RowList, type RowSectionProps } from './row-list';
import { TermPicker } from './term-picker';

/** Education rows: degree, institution, field of study, dates, grade and a description. */
export function EducationRows({ rows, onChange, problems }: RowSectionProps<EducationDraft>) {
  const t = useTranslations('consoleExpertForm');
  const tDegree = useTranslations('enums.degree');
  const degrees = DEGREES.map((value) => ({ value, label: tDegree(value) }));
  return (
    <RowList
      rows={rows}
      onChange={onChange}
      problems={problems}
      listProblem={problems.fields.educations}
      create={newEducation}
      labels={{
        add: t('row.add.education'),
        empty: t('row.empty.education'),
        row: (index) => t('row.label.education', { index }),
      }}
      renderRow={(row, set, { fields }) => (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t('field.degree')} problem={fields.degree}>
            {(control) => (
              <OptionalSelect
                control={control}
                value={row.degree}
                options={degrees}
                onChange={(degree) => {
                  set({ degree });
                }}
              />
            )}
          </Field>
          <Field label={t('field.institution')} problem={fields.institutionId}>
            {(control) => (
              <TermPicker
                kind="organization"
                id={control.id}
                labelledBy={control.labelId}
                describedBy={control.describedBy}
                invalid={control.invalid}
                value={row.institution}
                onChange={(institution) => {
                  set({ institution });
                }}
              />
            )}
          </Field>
          <Field label={t('field.fieldOfStudy')} problem={fields.fieldOfStudy}>
            {(control) => (
              <Input
                id={control.id}
                maxLength={200}
                aria-describedby={control.describedBy}
                aria-invalid={control.invalid || undefined}
                value={row.fieldOfStudy}
                onChange={(event) => {
                  set({ fieldOfStudy: event.target.value });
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
          <Field label={t('field.endDate')} problem={fields.endDate}>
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
          <Field label={t('field.grade')} problem={fields.grade}>
            {(control) => (
              <Input
                id={control.id}
                maxLength={60}
                aria-describedby={control.describedBy}
                aria-invalid={control.invalid || undefined}
                value={row.grade}
                onChange={(event) => {
                  set({ grade: event.target.value });
                }}
              />
            )}
          </Field>
          <Field
            label={t('field.description')}
            problem={fields.description}
            className="sm:col-span-2 lg:col-span-3"
          >
            {(control) => (
              <Textarea
                id={control.id}
                rows={3}
                maxLength={2000}
                aria-describedby={control.describedBy}
                aria-invalid={control.invalid || undefined}
                value={row.description}
                onChange={(event) => {
                  set({ description: event.target.value });
                }}
              />
            )}
          </Field>
        </div>
      )}
    />
  );
}
