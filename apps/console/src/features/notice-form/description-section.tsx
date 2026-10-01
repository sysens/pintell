'use client';

import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { RichTextField } from '@/features/expert-form/rich-text-field';

import { bindText, NoticeField, TextField, type FormBinding } from './controls';
import { SubSection } from './sub-section';

const terms = (path: string) => `opportunity.terms.${path}`;

/**
 * "Tavsif": the notice text readers see (rich text; the API sanitises it with the notice
 * allow-list) and the Terms of Reference summary: objective, scope, outputs, expertise and
 * keywords.
 */
export function DescriptionSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  return (
    <SectionCard title={t('section.description')}>
      <div className="flex flex-col gap-4">
        <NoticeField
          label={t('field.body')}
          hint={t('hint.body')}
          problem={form.problems.get('bodyHtml')}
        >
          {(control) => (
            <RichTextField
              value={form.draft.bodyHtml}
              labelledBy={control.labelId}
              describedBy={control.describedBy}
              invalid={control.invalid}
              onChange={(bodyHtml) => {
                form.patch({ bodyHtml });
              }}
            />
          )}
        </NoticeField>
        <SubSection title={t('section.terms')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('field.objective')}
              kind="area"
              rows={4}
              maxLength={40_000}
              className="sm:col-span-2"
              {...bindText(form, 'termsObjective', terms('objective'))}
            />
            <TextField
              label={t('field.scope')}
              kind="area"
              rows={4}
              maxLength={40_000}
              className="sm:col-span-2"
              {...bindText(form, 'termsScope', terms('scope'))}
            />
            <TextField
              label={t('field.outputs')}
              kind="area"
              rows={4}
              maxLength={40_000}
              className="sm:col-span-2"
              {...bindText(form, 'termsOutputs', terms('outputs'))}
            />
            <TextField
              label={t('field.expertise')}
              kind="lines"
              {...bindText(form, 'termsExpertise', terms('expertise'))}
            />
            <TextField
              label={t('field.keywords')}
              kind="lines"
              {...bindText(form, 'termsKeywords', terms('keywords'))}
            />
          </div>
        </SubSection>
      </div>
    </SectionCard>
  );
}
