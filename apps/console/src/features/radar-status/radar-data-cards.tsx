'use client';

import type { ConsoleRadarStatus, RadarCoverage } from '@pintell/contracts';
import {
  KeyValueList,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { ToneBadge } from '@/components/data/tone-badge';
import { ModuleLink } from '@/features/content-shared/content-links';
import { explorerProjectHref } from '@/features/content-shared/links';
import type { Formatters } from '@/lib/format/use-format';

/** A count that should be zero: bold when it is not. */
function Count({ value, format }: { value: number; format: Formatters }) {
  return <span className={value > 0 ? 'font-semibold' : undefined}>{format.number(value)}</span>;
}

/** Stored notice and project results: current rules, older rules, never computed. */
export function CoverageCard({
  status,
  format,
}: {
  status: ConsoleRadarStatus;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.radar.coverage');
  const rows: readonly { id: 'notices' | 'projects'; coverage: RadarCoverage }[] = [
    { id: 'notices', coverage: status.notices },
    { id: 'projects', coverage: status.projects },
  ];
  return (
    <SectionCard
      title={t('title')}
      description={t('description', { version: status.rulesVersion })}
      flush
    >
      <Table>
        <TableCaption className="sr-only">{t('caption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('kind')}</TableHead>
            <TableHead className="text-right">{t('total')}</TableHead>
            <TableHead className="text-right">{t('current')}</TableHead>
            <TableHead className="text-right">{t('outdated')}</TableHead>
            <TableHead className="text-right">{t('missing')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ id, coverage }) => (
            <TableRow key={id}>
              <TableCell className="font-medium">{t(id)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {format.number(coverage.total)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {format.number(coverage.current)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <Count value={coverage.outdated} format={format} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <Count value={coverage.missing} format={format} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SectionCard>
  );
}

/** The debarment list and the Inspection Panel register, with their dates. */
export function ListsCard({ status, format }: { status: ConsoleRadarStatus; format: Formatters }) {
  const t = useTranslations('consolePipeline.radar.lists');
  const { sanctions, panel } = status;
  const stamp = (iso: string | null) =>
    iso === null ? t('none') : <time dateTime={iso}>{format.dateTime(iso)}</time>;
  return (
    <SectionCard title={t('title')}>
      <KeyValueList
        items={[
          { id: 'sanctions', label: t('sanctions'), value: stamp(sanctions.confirmedAt) },
          { id: 'listings', label: t('listings'), value: format.number(sanctions.listings) },
          {
            id: 'stops',
            label: t('stopsOn'),
            value:
              sanctions.stopsOn === null ? (
                t('none')
              ) : (
                <ToneBadge tone={sanctions.stale ? 'danger' : 'neutral'}>
                  {format.calendarDate(sanctions.stopsOn)}
                </ToneBadge>
              ),
          },
          { id: 'panel', label: t('panel'), value: stamp(panel.fetchedAt) },
          { id: 'cases', label: t('cases'), value: format.number(panel.cases) },
        ]}
      />
    </SectionCard>
  );
}

/** ISR reads by outcome, and the reports the radar could not use, newest first. */
export function IsrCard({ status, format }: { status: ConsoleRadarStatus; format: Formatters }) {
  const t = useTranslations('consolePipeline.radar.isr');
  const { isr } = status;
  return (
    <SectionCard
      title={t('title')}
      description={t('description')}
      contentClassName="flex flex-col gap-4"
    >
      <KeyValueList
        items={[
          { id: 'parsed', label: t('parsed'), value: format.number(isr.parsed) },
          {
            id: 'failed',
            label: t('failed'),
            value: <Count value={isr.failed} format={format} />,
          },
          {
            id: 'not-isr',
            label: t('notIsr'),
            value: <Count value={isr.notIsr} format={format} />,
          },
        ]}
      />
      <Table>
        <TableCaption className="sr-only">{t('caption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('project')}</TableHead>
            <TableHead>{t('document')}</TableHead>
            <TableHead>{t('status')}</TableHead>
            <TableHead>{t('error')}</TableHead>
            <TableHead className="whitespace-nowrap">{t('fetchedAt')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isr.problems.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="text-muted-foreground text-sm">
                {t('empty')}
              </TableCell>
            </TableRow>
          ) : (
            isr.problems.map((problem) => (
              <TableRow key={problem.documentId}>
                <TableCell className="font-mono text-xs">
                  <ModuleLink module="explorer" href={explorerProjectHref(problem.projectId)}>
                    {problem.projectId}
                  </ModuleLink>
                </TableCell>
                <TableCell className="font-mono text-xs">{problem.documentId}</TableCell>
                <TableCell>
                  <ToneBadge tone="warning">
                    {problem.status === 'failed' ? t('failed') : t('notIsr')}
                  </ToneBadge>
                </TableCell>
                <TableCell className="max-w-md text-xs break-words whitespace-normal">
                  {problem.error ?? '—'}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  <time dateTime={problem.fetchedAt}>{format.dateTime(problem.fetchedAt)}</time>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </SectionCard>
  );
}
