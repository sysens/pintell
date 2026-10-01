'use client';

import { CEFR_LEVELS, LANGUAGE_PROFICIENCIES } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { newLanguage, type LanguageDraft } from './draft';
import { Field, OptionalSelect } from './form-field';
import { RowList, type RowSectionProps } from './row-list';
import { TermPicker } from './term-picker';

/** Language rows: the language (required, listed once), a CEFR level and a proficiency. */
export function LanguageRows({ rows, onChange, problems }: RowSectionProps<LanguageDraft>) {
  const t = useTranslations('consoleExpertForm');
  const tEnums = useTranslations('enums');
  const levels = CEFR_LEVELS.map((value) => ({ value, label: tEnums(`cefrLevel.${value}`) }));
  const proficiencies = LANGUAGE_PROFICIENCIES.map((value) => ({
    value,
    label: tEnums(`languageProficiency.${value}`),
  }));
  return (
    <RowList
      rows={rows}
      onChange={onChange}
      problems={problems}
      listProblem={problems.fields.languages}
      create={newLanguage}
      labels={{
        add: t('row.add.language'),
        empty: t('row.empty.language'),
        row: (index) => t('row.label.language', { index }),
      }}
      renderRow={(row, set, { fields }) => (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('field.language')} required problem={fields.languageId}>
            {(control) => (
              <TermPicker
                kind="language"
                id={control.id}
                labelledBy={control.labelId}
                describedBy={control.describedBy}
                invalid={control.invalid}
                value={row.language}
                onChange={(language) => {
                  set({ language });
                }}
              />
            )}
          </Field>
          <Field label={t('field.level')} problem={fields.level}>
            {(control) => (
              <OptionalSelect
                control={control}
                value={row.level}
                options={levels}
                onChange={(level) => {
                  set({ level });
                }}
              />
            )}
          </Field>
          <Field label={t('field.proficiency')} problem={fields.proficiency}>
            {(control) => (
              <OptionalSelect
                control={control}
                value={row.proficiency}
                options={proficiencies}
                onChange={(proficiency) => {
                  set({ proficiency });
                }}
              />
            )}
          </Field>
        </div>
      )}
    />
  );
}
