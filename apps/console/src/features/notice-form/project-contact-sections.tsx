'use client';

import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';

import { bindText, TextField, type FormBinding } from './controls';

/** "Loyiha": the project the tender belongs to and the funder's own bid reference. */
export function ProjectSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  return (
    <SectionCard title={t('section.project')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('field.projectId')}
          hint={t('hint.projectId')}
          mono
          maxLength={64}
          {...bindText(form, 'projectId')}
        />
        <TextField
          label={t('field.bidReference')}
          maxLength={255}
          {...bindText(form, 'bidReference')}
        />
        <TextField
          label={t('field.projectName')}
          maxLength={1000}
          className="sm:col-span-2"
          {...bindText(form, 'projectName')}
        />
      </div>
    </SectionCard>
  );
}

/**
 * "Buyurtmachi va aloqa": the contracting authority and its contact as the notice prints
 * them. Kept as published text, like a bank's own contact fields.
 */
export function ContactSection({ form }: { form: FormBinding }) {
  const t = useTranslations('consoleNoticeForm');
  return (
    <SectionCard title={t('section.contact')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label={t('field.contactOrganization')}
          maxLength={512}
          {...bindText(form, 'contactOrganization')}
        />
        <TextField
          label={t('field.contactName')}
          maxLength={255}
          {...bindText(form, 'contactName')}
        />
        <TextField
          label={t('field.contactAddress')}
          kind="area"
          rows={2}
          maxLength={1000}
          className="sm:col-span-2"
          {...bindText(form, 'contactAddress')}
        />
        <TextField
          label={t('field.contactCity')}
          maxLength={255}
          {...bindText(form, 'contactCity')}
        />
        <TextField
          label={t('field.contactCountry')}
          maxLength={255}
          {...bindText(form, 'contactCountry')}
        />
        <TextField
          label={t('field.contactPhone')}
          kind="tel"
          maxLength={128}
          {...bindText(form, 'contactPhone')}
        />
        <TextField
          label={t('field.contactEmail')}
          kind="email"
          maxLength={320}
          {...bindText(form, 'contactEmail')}
        />
        <TextField
          label={t('field.contactWebUrl')}
          kind="url"
          hint={t('hint.url')}
          maxLength={512}
          className="sm:col-span-2"
          {...bindText(form, 'contactWebUrl')}
        />
      </div>
    </SectionCard>
  );
}
