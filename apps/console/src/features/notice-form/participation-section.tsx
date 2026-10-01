'use client';

import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';

import { YesNoSelect } from './choice-controls';
import { bindText, NoticeField, TextField, type FormBinding } from './controls';

const eligibility = (path: string) => `opportunity.eligibility.${path}`;

/**
 * "Ishtirok va shartnoma": the engagement length and contract type, and who may take
 * part — firms from non-member countries, nominated personnel, national consultants.
 */
export function ParticipationSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const { draft, patch, problems } = form;
  return (
    <SectionCard title={t('section.participation')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('field.engagementMonths')}
          kind="number"
          {...bindText(form, 'engagementMonths', 'opportunity.engagementMonths')}
        />
        <TextField
          label={t('field.contractType')}
          maxLength={200}
          {...bindText(form, 'contractType', 'opportunity.contractType')}
        />
        <NoticeField
          label={t('field.openToNonMembers')}
          problem={problems.get(eligibility('openToNonMemberCountries'))}
        >
          {(control) => (
            <YesNoSelect
              control={control}
              value={draft.openToNonMembers}
              onChange={(openToNonMembers) => {
                patch({ openToNonMembers });
              }}
            />
          )}
        </NoticeField>
        <TextField
          label={t('field.personnelCountries')}
          kind="area"
          rows={2}
          maxLength={1000}
          className="sm:col-start-1"
          {...bindText(form, 'personnelCountries', eligibility('personnelCountries'))}
        />
        <TextField
          label={t('field.nationalCountries')}
          kind="lines"
          rows={2}
          {...bindText(form, 'nationalCountries', eligibility('nationalCountries'))}
        />
      </div>
    </SectionCard>
  );
}
