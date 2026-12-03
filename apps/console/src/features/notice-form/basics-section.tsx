'use client';

import { BANK_OPPORTUNITY_NOTICE_TYPES } from '@pintell/contracts';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { SectionCard } from '@/components/data/section-card';

import { ClassificationFields } from './classification-fields';
import { bindText, TextField, type FormBinding } from './controls';
import { DuplicateStatus } from './duplicate-status';
import { FunderFields, type BankNumberMode } from './funder-fields';
import type { DuplicateCheck } from './use-duplicate-check';

/**
 * "Asosiy": what the tender is (title, countries, type, status, language), who funds it,
 * and how it is classified. The duplicate check answers under the funder fields, since the
 * title and the bank number both feed it.
 */
export function BasicsSection({
  form,
  duplicate,
  bankNumber,
}: {
  form: FormBinding;
  duplicate: DuplicateCheck;
  bankNumber: BankNumberMode;
}) {
  const t = useTranslations('consoleNoticeForm');
  const noticeTypes = useId();

  return (
    <SectionCard title={t('section.basics')} description={t('section.basicsDescription')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('field.title')}
          kind="area"
          rows={2}
          required
          maxLength={1000}
          className="sm:col-span-2"
          {...bindText(form, 'title')}
        />
        <TextField
          label={t('field.country')}
          required
          hint={t('hint.country')}
          maxLength={100}
          {...bindText(form, 'country')}
        />
        <TextField
          label={t('field.countries')}
          kind="lines"
          rows={2}
          hint={t('hint.countries')}
          {...bindText(form, 'countries')}
        />
        <FunderFields form={form} bankNumber={bankNumber} />
        <DuplicateStatus check={duplicate} className="sm:col-span-2" />
        <TextField
          label={t('field.noticeType')}
          hint={t('hint.noticeType')}
          maxLength={255}
          list={noticeTypes}
          {...bindText(form, 'noticeType')}
        />
        <datalist id={noticeTypes}>
          {BANK_OPPORTUNITY_NOTICE_TYPES.map((type) => (
            <option key={type} value={type} />
          ))}
        </datalist>
        <TextField
          label={t('field.noticeStatus')}
          maxLength={64}
          {...bindText(form, 'noticeStatus')}
        />
        <TextField
          label={t('field.noticeLanguage')}
          maxLength={64}
          {...bindText(form, 'noticeLanguage')}
        />
        <ClassificationFields form={form} />
      </div>
    </SectionCard>
  );
}
