'use client';

import type { ConsoleNoticeDetail } from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { ExternalLink, ModuleLink } from '@/features/content-shared/content-links';
import { explorerProjectHref } from '@/features/content-shared/links';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

interface FactsProps {
  notice: ConsoleNoticeDetail;
  format: Formatters;
}

function Mono({ children }: { children: string }) {
  return <span className="font-mono text-xs break-all">{children}</span>;
}

/** What the notice says about itself, as mirrored or entered, and how it reached Pintell. */
export function NoticeFactsCard({ notice, format }: FactsProps) {
  const t = useTranslations('consolePipeline.notices.facts');
  const tEnums = useTranslations('enums');
  const countryLabel = useUpstreamLabel('country');
  const typeLabel = useUpstreamLabel('noticeType');
  const methodLabel = useUpstreamLabel('procurementMethod');
  const method =
    notice.procurementMethodName === null
      ? notice.procurementMethodCode
      : notice.procurementMethodCode === null
        ? methodLabel(notice.procurementMethodName)
        : t('methodValue', {
            name: methodLabel(notice.procurementMethodName),
            code: notice.procurementMethodCode,
          });
  const deadline =
    notice.deadlineDate === null
      ? null
      : notice.deadlineTime === null
        ? format.calendarDate(notice.deadlineDate)
        : t('deadlineValue', {
            date: format.calendarDate(notice.deadlineDate),
            time: notice.deadlineTime,
          });

  return (
    <SectionCard title={t('title')}>
      <KeyValueList
        items={[
          { id: 'id', label: t('id'), value: <Mono>{notice.id}</Mono> },
          {
            id: 'reference',
            label: t('reference'),
            value: notice.referenceNo === null ? null : <Mono>{notice.referenceNo}</Mono>,
          },
          {
            id: 'source',
            label: t('source'),
            value:
              notice.source === 'other' && notice.funderName !== null
                ? notice.funderName
                : tEnums(`source.${notice.source}`),
          },
          {
            id: 'provenance',
            label: t('provenance'),
            value: tEnums(`provenance.${notice.provenance}`),
          },
          {
            id: 'createdBy',
            label: t('createdBy'),
            value:
              notice.createdBy === null ? null : (notice.createdBy.name ?? notice.createdBy.id),
          },
          { id: 'type', label: t('type'), value: typeLabel(notice.noticeType) },
          { id: 'status', label: t('status'), value: notice.noticeStatus },
          {
            id: 'countries',
            label: t('countries'),
            value: notice.countries.map((country) => countryLabel(country)).join(', '),
          },
          {
            id: 'project',
            label: t('project'),
            value:
              notice.projectId === null ? null : (
                <span className="flex flex-col">
                  <ModuleLink
                    module="explorer"
                    href={explorerProjectHref(notice.projectId)}
                    className="font-mono text-xs"
                  >
                    {notice.projectId}
                  </ModuleLink>
                  {notice.projectName === null ? null : <span>{notice.projectName}</span>}
                </span>
              ),
          },
          { id: 'language', label: t('language'), value: notice.noticeLanguage },
          {
            id: 'published',
            label: t('published'),
            value: notice.publishedOn === null ? null : format.calendarDate(notice.publishedOn),
          },
          { id: 'deadline', label: t('deadline'), value: deadline },
          { id: 'group', label: t('procurementGroup'), value: notice.procurementGroup },
          { id: 'method', label: t('procurementMethod'), value: method },
        ]}
      />
    </SectionCard>
  );
}

/** Our reading of the notice: category and how it was decided. */
export function ClassificationCard({ notice, format }: FactsProps) {
  const t = useTranslations('consolePipeline.notices.classification');
  const tEnums = useTranslations('enums');
  const tValue = useTranslations('consoleLayout.value');
  const { classification } = notice;
  return (
    <SectionCard title={t('title')}>
      <KeyValueList
        items={[
          { id: 'category', label: t('category'), value: tEnums(`category.${notice.category}`) },
          {
            id: 'subcategory',
            label: t('subcategory'),
            value: notice.subcategory === null ? null : tEnums(`subcategory.${notice.subcategory}`),
          },
          {
            id: 'audience',
            label: t('audience'),
            value: notice.audience === null ? null : tEnums(`audience.${notice.audience}`),
          },
          {
            id: 'source',
            label: t('source'),
            value:
              classification.source === null
                ? t('unclassified')
                : tEnums(`categorySource.${classification.source}`),
          },
          {
            id: 'confidence',
            label: t('confidence'),
            value:
              classification.confidence === null
                ? null
                : tValue('percent', {
                    value: format.number(Math.round(classification.confidence * 100)),
                  }),
          },
          { id: 'rationale', label: t('rationale'), value: classification.rationale },
          {
            id: 'updated',
            label: t('updated'),
            value:
              classification.updatedAt === null ? null : format.dateTime(classification.updatedAt),
          },
        ]}
      />
    </SectionCard>
  );
}

/** Bookkeeping of the mirrored record: identity of its content and when it moved. */
export function RecordCard({ notice, format }: FactsProps) {
  const t = useTranslations('consolePipeline.notices.record');
  return (
    <SectionCard title={t('title')}>
      <KeyValueList
        items={[
          { id: 'hash', label: t('contentHash'), value: <Mono>{notice.contentHash}</Mono> },
          { id: 'created', label: t('created'), value: format.dateTime(notice.createdAt) },
          { id: 'updated', label: t('updated'), value: format.dateTime(notice.updatedAt) },
          { id: 'synced', label: t('synced'), value: format.dateTime(notice.lastSyncedAt) },
          {
            id: 'url',
            label: t('sourceUrl'),
            value:
              notice.sourceUrl === null ? null : (
                <ExternalLink href={notice.sourceUrl} className="text-xs">
                  {notice.sourceUrl}
                </ExternalLink>
              ),
          },
        ]}
      />
    </SectionCard>
  );
}

/** Contact fields exactly as upstream sent them: unvalidated, so shown as text, never as links. */
export function ContactCard({ notice }: { notice: ConsoleNoticeDetail }) {
  const t = useTranslations('consolePipeline.notices.contact');
  const { contact } = notice;
  const empty = Object.values(contact).every((value) => value === null || value.trim() === '');
  return (
    <SectionCard title={t('title')} description={t('description')}>
      {empty ? (
        <p className="text-muted-foreground text-sm">{t('empty')}</p>
      ) : (
        <KeyValueList
          items={[
            { id: 'name', label: t('name'), value: contact.name },
            { id: 'organization', label: t('organization'), value: contact.organization },
            { id: 'email', label: t('email'), value: contact.email },
            { id: 'phone', label: t('phone'), value: contact.phone },
            { id: 'address', label: t('address'), value: contact.address },
            { id: 'country', label: t('country'), value: contact.country },
            { id: 'web', label: t('web'), value: contact.webUrl },
          ]}
        />
      )}
    </SectionCard>
  );
}
