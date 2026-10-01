'use client';

import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';

import { CheckField, EnumSelect } from './choice-controls';
import { bindText, NoticeField, TextField, type FormBinding } from './controls';
import { APPLY_KINDS } from './draft';
import { SubSection } from './sub-section';

const submission = (path: string) => `opportunity.submission.${path}`;
const person = (path: string) => `opportunity.submission.contact.${path}`;
const channel = (path: string) => `opportunity.applyChannel.${path}`;

/** Where a vendor responds: nowhere stated, the funder's portal, or an e-mail address. */
function ApplyChannelFields({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  const { draft, patch, problems } = form;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <NoticeField label={t('field.applyKind')} problem={problems.get(channel('kind'))}>
        {(control) => (
          <EnumSelect
            control={control}
            value={draft.applyKind}
            options={APPLY_KINDS.map((kind) => ({ value: kind, label: t(`option.apply.${kind}`) }))}
            onChange={(applyKind) => {
              patch({ applyKind });
            }}
          />
        )}
      </NoticeField>
      {draft.applyKind === 'portal' ? (
        <>
          <TextField
            label={t('field.applyUrl')}
            kind="url"
            required
            hint={t('hint.url')}
            maxLength={2048}
            className="sm:col-start-1"
            {...bindText(form, 'applyUrl', channel('url'))}
          />
          <TextField
            label={t('field.applyReference')}
            maxLength={200}
            {...bindText(form, 'applyReference', channel('reference'))}
          />
          <CheckField
            label={t('field.applyDeepLink')}
            checked={draft.applyDeepLink}
            className="sm:col-span-2"
            onChange={(applyDeepLink) => {
              patch({ applyDeepLink });
            }}
          />
        </>
      ) : null}
      {draft.applyKind === 'email' ? (
        <TextField
          label={t('field.applyEmail')}
          kind="email"
          required
          maxLength={320}
          {...bindText(form, 'applyEmail', channel('email'))}
        />
      ) : null}
    </div>
  );
}

/**
 * "Topshirish shartlari": how and in what language a proposal is submitted, the
 * clarification and validity dates, the person to write to, and where to apply.
 */
export function SubmissionSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  return (
    <SectionCard title={t('section.submission')}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('field.submissionFormat')}
            maxLength={300}
            {...bindText(form, 'submissionFormat', submission('format'))}
          />
          <TextField
            label={t('field.submissionLanguage')}
            maxLength={100}
            {...bindText(form, 'submissionLanguage', submission('language'))}
          />
          <TextField
            label={t('field.clarificationDeadline')}
            kind="date"
            {...bindText(form, 'clarificationDeadline', submission('clarificationDeadline'))}
          />
          <TextField
            label={t('field.proposalValidity')}
            kind="date"
            {...bindText(form, 'proposalValidity', submission('proposalValidity'))}
          />
        </div>
        <SubSection title={t('section.contactPerson')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('field.personName')}
              maxLength={300}
              {...bindText(form, 'personName', person('name'))}
            />
            <TextField
              label={t('field.personRole')}
              maxLength={300}
              {...bindText(form, 'personRole', person('role'))}
            />
            <TextField
              label={t('field.personOrganization')}
              maxLength={500}
              {...bindText(form, 'personOrganization', person('organization'))}
            />
            <TextField
              label={t('field.personAddress')}
              maxLength={1000}
              {...bindText(form, 'personAddress', person('address'))}
            />
            <TextField
              label={t('field.personPhones')}
              kind="lines"
              rows={2}
              {...bindText(form, 'personPhones', person('phones'))}
            />
            <TextField
              label={t('field.personEmails')}
              kind="lines"
              rows={2}
              {...bindText(form, 'personEmails', person('emails'))}
            />
            <TextField
              label={t('field.personCcEmails')}
              kind="lines"
              rows={2}
              {...bindText(form, 'personCcEmails', person('ccEmails'))}
            />
          </div>
        </SubSection>
        <SubSection title={t('section.applyChannel')}>
          <ApplyChannelFields form={form} />
        </SubSection>
      </div>
    </SectionCard>
  );
}
