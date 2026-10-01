'use client';

import { Input } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { newMembership, type MembershipDraft } from './draft';
import { Field } from './form-field';
import { RowList, type RowSectionProps } from './row-list';
import { TermPicker } from './term-picker';

/** Organization membership rows: the organization (required) and optional dates. */
export function MembershipRows({ rows, onChange, problems }: RowSectionProps<MembershipDraft>) {
  const t = useTranslations('consoleExpertForm');
  return (
    <RowList
      rows={rows}
      onChange={onChange}
      problems={problems}
      listProblem={problems.fields.organizations}
      create={newMembership}
      labels={{
        add: t('row.add.organization'),
        empty: t('row.empty.organization'),
        row: (index) => t('row.label.organization', { index }),
      }}
      renderRow={(row, set, { fields }) => (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('field.organization')} required problem={fields.organizationId}>
            {(control) => (
              <TermPicker
                kind="organization"
                id={control.id}
                labelledBy={control.labelId}
                describedBy={control.describedBy}
                invalid={control.invalid}
                value={row.organization}
                onChange={(organization) => {
                  set({ organization });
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
        </div>
      )}
    />
  );
}
