'use client';

import type { ConsoleProjectProfile } from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { ErrorDetail } from '@/components/data/error-detail';
import { SectionCard } from '@/components/data/section-card';
import { ExternalLink } from '@/features/content-shared/content-links';
import type { ContentFormatters } from '@/features/content-shared/format';
import type { Formatters } from '@/lib/format/use-format';

type Esrs = NonNullable<ConsoleProjectProfile['esrs']>;

/** The ESRS title and date, linked to its PDF (or its page) when one was mirrored. */
function EsrsValue({ esrs, format }: { esrs: Esrs; format: Formatters }) {
  const href = esrs.pdfUrl ?? esrs.pageUrl;
  const label =
    esrs.date === null ? esrs.title : `${esrs.title} · ${format.calendarDate(esrs.date)}`;
  return href === null ? label : <ExternalLink href={href}>{label}</ExternalLink>;
}

/**
 * The mirrored project row (legacy admin ProjectProfile): what the Bank publishes about
 * the project and the mirror's bookkeeping, so a stale project page can be explained.
 */
export function ProjectProfileCard({
  profile,
  format,
  content,
}: {
  profile: ConsoleProjectProfile | null;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consoleLayout.content.projectProfile');
  if (profile === null) {
    return (
      <SectionCard title={t('title')}>
        <p className="text-muted-foreground text-sm">{t('notMirrored')}</p>
      </SectionCard>
    );
  }
  const instant = (iso: string | null) => (iso === null ? null : format.dateTime(iso));
  const list = (values: string[]) => (values.length === 0 ? null : values.join(', '));
  return (
    <SectionCard title={t('title')} description={t('description')}>
      <KeyValueList
        items={[
          { id: 'status', label: t('status'), value: profile.status },
          { id: 'instrument', label: t('lendingInstrument'), value: profile.lendingInstrument },
          { id: 'agency', label: t('implementingAgency'), value: profile.implementingAgency },
          { id: 'leads', label: t('teamLeadRaw'), value: profile.teamLeadRaw },
          { id: 'sectors', label: t('sectors'), value: list(profile.sectors) },
          { id: 'themes', label: t('themes'), value: list(profile.themes) },
          {
            id: 'total',
            label: t('totalAmount'),
            value: profile.totalAmountUsd === null ? null : content.usd(profile.totalAmountUsd),
          },
          { id: 'display', label: t('totalAmountDisplay'), value: profile.totalAmountDisplay },
          {
            id: 'commitment',
            label: t('commitmentAmount'),
            value:
              profile.commitmentAmountUsd === null
                ? null
                : content.usd(profile.commitmentAmountUsd),
          },
          {
            id: 'approval',
            label: t('boardApproval'),
            value:
              profile.boardApprovalDate === null
                ? null
                : format.calendarDate(profile.boardApprovalDate),
          },
          {
            id: 'closing',
            label: t('closing'),
            value: profile.closingDate === null ? null : format.calendarDate(profile.closingDate),
          },
          {
            id: 'esrs',
            label: t('esrs'),
            value: profile.esrs === null ? null : <EsrsValue esrs={profile.esrs} format={format} />,
          },
          {
            id: 'documents',
            label: t('documentsCount'),
            value: format.number(profile.documentsCount),
          },
          {
            id: 'url',
            label: t('projectUrl'),
            value:
              profile.projectUrl === null ? null : (
                <ExternalLink href={profile.projectUrl} className="text-xs">
                  {profile.projectUrl}
                </ExternalLink>
              ),
          },
          { id: 'fetched', label: t('fetchedAt'), value: instant(profile.fetchedAt) ?? t('never') },
          {
            id: 'documentsFetched',
            label: t('documentsFetchedAt'),
            value: instant(profile.documentsFetchedAt) ?? t('never'),
          },
          { id: 'attempt', label: t('lastAttempt'), value: instant(profile.lastAttemptAt) },
          {
            id: 'errors',
            label: t('errorCount'),
            value: format.number(profile.errorCount),
          },
          {
            id: 'error',
            label: t('lastError'),
            value: profile.lastError === null ? null : <ErrorDetail message={profile.lastError} />,
          },
          { id: 'retry', label: t('nextRetry'), value: instant(profile.nextRetryAt) },
        ]}
      />
    </SectionCard>
  );
}
