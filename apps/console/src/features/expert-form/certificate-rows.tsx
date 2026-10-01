'use client';

import { Input } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { newCertificate, type CertificateDraft } from './draft';
import { Field } from './form-field';
import { RowList, type RowSectionProps } from './row-list';
import { TermPicker } from './term-picker';

/** Certificate rows: the certificate (required), issuer, date, credential id and purpose. */
export function CertificateRows({ rows, onChange, problems }: RowSectionProps<CertificateDraft>) {
  const t = useTranslations('consoleExpertForm');
  return (
    <RowList
      rows={rows}
      onChange={onChange}
      problems={problems}
      listProblem={problems.fields.certificates}
      create={newCertificate}
      labels={{
        add: t('row.add.certificate'),
        empty: t('row.empty.certificate'),
        row: (index) => t('row.label.certificate', { index }),
      }}
      renderRow={(row, set, { fields }) => (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={t('field.certificate')} required problem={fields.certificateId}>
            {(control) => (
              <TermPicker
                kind="certificate"
                id={control.id}
                labelledBy={control.labelId}
                describedBy={control.describedBy}
                invalid={control.invalid}
                value={row.certificate}
                onChange={(certificate) => {
                  set({ certificate });
                }}
              />
            )}
          </Field>
          <Field label={t('field.issuer')} problem={fields.issuerId}>
            {(control) => (
              <TermPicker
                kind="organization"
                id={control.id}
                labelledBy={control.labelId}
                describedBy={control.describedBy}
                invalid={control.invalid}
                value={row.issuer}
                onChange={(issuer) => {
                  set({ issuer });
                }}
              />
            )}
          </Field>
          <Field label={t('field.issuedOn')} problem={fields.issuedOn}>
            {(control) => (
              <Input
                type="date"
                id={control.id}
                aria-describedby={control.describedBy}
                aria-invalid={control.invalid || undefined}
                value={row.issuedOn}
                onChange={(event) => {
                  set({ issuedOn: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t('field.credentialId')} problem={fields.credentialId}>
            {(control) => (
              <Input
                id={control.id}
                maxLength={200}
                aria-describedby={control.describedBy}
                aria-invalid={control.invalid || undefined}
                value={row.credentialId}
                onChange={(event) => {
                  set({ credentialId: event.target.value });
                }}
              />
            )}
          </Field>
          <Field
            label={t('field.purpose')}
            problem={fields.purpose}
            className="sm:col-span-2 lg:col-span-2"
          >
            {(control) => (
              <Input
                id={control.id}
                maxLength={300}
                aria-describedby={control.describedBy}
                aria-invalid={control.invalid || undefined}
                value={row.purpose}
                onChange={(event) => {
                  set({ purpose: event.target.value });
                }}
              />
            )}
          </Field>
        </div>
      )}
    />
  );
}
