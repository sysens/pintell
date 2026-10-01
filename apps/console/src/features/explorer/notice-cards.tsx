'use client';

import type { ConsoleNotice, ExplorerNoticeDetail } from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { ExternalLink, ModuleLink } from '@/features/content-shared/content-links';
import { explorerProjectHref, reviewHref } from '@/features/content-shared/links';
import { ExtractionStateBadge } from '@/features/content-shared/status-badges';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

/** The notice as the console lists it (`consoleNoticeSchema`). */
export function ExplorerNoticeFacts({
  notice,
  format,
}: {
  notice: ConsoleNotice;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.explorer.notice');
  const tEnums = useTranslations('enums');
  const countryLabel = useUpstreamLabel('country');
  const typeLabel = useUpstreamLabel('noticeType');
  return (
    <SectionCard title={t('facts')}>
      <KeyValueList
        items={[
          {
            id: 'id',
            label: t('id'),
            value: <span className="font-mono text-xs">{notice.id}</span>,
          },
          {
            id: 'reference',
            label: t('reference'),
            value:
              notice.referenceNo === null ? null : (
                <span className="font-mono text-xs break-all">{notice.referenceNo}</span>
              ),
          },
          { id: 'source', label: t('source'), value: tEnums(`source.${notice.source}`) },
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
                <ModuleLink
                  module="explorer"
                  href={explorerProjectHref(notice.projectId)}
                  className="font-mono text-xs"
                >
                  {notice.projectId}
                </ModuleLink>
              ),
          },
          {
            id: 'published',
            label: t('published'),
            value: notice.publishedOn === null ? null : format.calendarDate(notice.publishedOn),
          },
          {
            id: 'deadline',
            label: t('deadline'),
            value: notice.deadlineDate === null ? null : format.calendarDate(notice.deadlineDate),
          },
          { id: 'method', label: t('method'), value: notice.procurementMethodCode },
          { id: 'category', label: t('category'), value: tEnums(`category.${notice.category}`) },
          {
            id: 'body',
            label: t('body'),
            value: t('bodyValue', {
              raw: format.number(notice.rawChars),
              sanitized: format.number(notice.sanitizedChars),
            }),
          },
          { id: 'synced', label: t('synced'), value: format.dateTime(notice.lastSyncedAt) },
          { id: 'updated', label: t('updated'), value: format.dateTime(notice.updatedAt) },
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

/** Whether requirements were read from the notice, at which depth, and how many. */
export function ExtractionCard({
  detail,
  format,
}: {
  detail: ExplorerNoticeDetail;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.explorer.notice');
  const tLayer = useTranslations('enums.extractionLayer');
  const { extraction } = detail;
  return (
    <SectionCard title={t('extraction')}>
      <KeyValueList
        items={[
          {
            id: 'state',
            label: t('extractionState'),
            value: <ExtractionStateBadge state={extraction.state} />,
          },
          {
            id: 'layers',
            label: t('layers'),
            value:
              extraction.layers.length === 0 ? (
                t('noLayers')
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {extraction.layers.map((layer) => (
                    <li key={layer}>
                      <span className="font-mono text-xs font-semibold">{layer}</span>{' '}
                      <span className="text-muted-foreground text-xs">{tLayer(layer)}</span>
                    </li>
                  ))}
                </ul>
              ),
          },
          {
            id: 'lastRun',
            label: t('lastRun'),
            value:
              extraction.lastRunAt === null ? t('neverRun') : format.dateTime(extraction.lastRunAt),
          },
          {
            id: 'requirements',
            label: t('requirements'),
            value: (
              <ModuleLink
                module="review"
                href={reviewHref({ noticeId: detail.notice.id })}
                className="font-semibold tabular-nums"
              >
                {t('requirementsValue', { count: detail.requirements })}
              </ModuleLink>
            ),
          },
        ]}
      />
    </SectionCard>
  );
}
