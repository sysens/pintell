'use client';

import type { ConsoleRadarStatus, RadarSweepState } from '@pintell/contracts';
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
import { type Tone, ToneBadge } from '@/components/data/tone-badge';
import { ModuleLink } from '@/features/content-shared/content-links';
import { explorerProjectHref } from '@/features/content-shared/links';
import type { Formatters } from '@/lib/format/use-format';

import { utcTime } from './radar-status-alerts';

const STATE_TONE: Readonly<Record<RadarSweepState, Tone>> = {
  ran: 'success',
  waiting: 'info',
  missed: 'danger',
  never: 'neutral',
};

export function SweepStateBadge({ state }: { state: RadarSweepState }) {
  const t = useTranslations('consolePipeline.radar.state');
  return <ToneBadge tone={STATE_TONE[state]}>{t(state)}</ToneBadge>;
}

function Instant({ iso, format }: { iso: string; format: Formatters }) {
  return <time dateTime={iso}>{format.dateTime(iso)}</time>;
}

/**
 * The daily sweep: whether it ran since it was due, what it queued, what it left
 * behind (projects without a radar computed since it began), and the project runs
 * BullMQ holds as failed since then, with their reasons.
 */
export function SweepCard({ status, format }: { status: ConsoleRadarStatus; format: Formatters }) {
  const t = useTranslations('consolePipeline.radar.sweep');
  const tRadar = useTranslations('consolePipeline.radar');
  const { sweep } = status;
  const failed =
    sweep.failed === null
      ? t('queueUnreadable')
      : sweep.failedCapped
        ? t('failedCapped', { count: format.number(sweep.failed) })
        : format.number(sweep.failed);
  return (
    <SectionCard
      title={t('title')}
      description={t('description', { time: utcTime(sweep.dueAt) })}
      contentClassName="flex flex-col gap-4"
    >
      <KeyValueList
        items={[
          { id: 'state', label: t('state'), value: <SweepStateBadge state={sweep.state} /> },
          {
            id: 'last',
            label: t('lastRun'),
            value:
              sweep.last === null ? (
                tRadar('tiles.noSweep')
              ) : (
                <Instant iso={sweep.last.startedAt} format={format} />
              ),
          },
          { id: 'due', label: t('due'), value: <Instant iso={sweep.dueAt} format={format} /> },
          {
            id: 'queued',
            label: t('queued'),
            value: sweep.last === null ? tRadar('unknown') : format.number(sweep.last.queued),
          },
          { id: 'projects', label: t('projects'), value: format.number(sweep.projects) },
          {
            id: 'behind',
            label: t('behind'),
            value:
              sweep.behind === null ? (
                tRadar('unknown')
              ) : (
                <span>
                  {format.number(sweep.behind)}{' '}
                  <span className="text-muted-foreground text-xs">({t('behindHint')})</span>
                </span>
              ),
          },
          { id: 'failed', label: t('failed'), value: failed },
          {
            id: 'panel',
            label: t('panelRefreshed'),
            value:
              sweep.last === null
                ? tRadar('unknown')
                : sweep.last.panelRefreshed
                  ? t('yes')
                  : t('no'),
          },
        ]}
      />
      <Table>
        <TableCaption className="sr-only">{t('failuresCaption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('project')}</TableHead>
            <TableHead>{t('reason')}</TableHead>
            <TableHead className="whitespace-nowrap">{t('failedAt')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sweep.recentFailures.length === 0 ? (
            <TableRow>
              <TableCell colSpan={3} className="text-muted-foreground text-sm">
                {sweep.failed === null ? t('queueUnreadable') : t('noFailures')}
              </TableCell>
            </TableRow>
          ) : (
            sweep.recentFailures.map((failure, index) => (
              <TableRow key={`${failure.projectId ?? ''}-${String(index)}`}>
                <TableCell className="font-mono text-xs">
                  {failure.projectId === null ? (
                    tRadar('unknown')
                  ) : (
                    <ModuleLink module="explorer" href={explorerProjectHref(failure.projectId)}>
                      {failure.projectId}
                    </ModuleLink>
                  )}
                </TableCell>
                <TableCell className="max-w-md text-xs break-words whitespace-normal">
                  {failure.reason ?? tRadar('unknown')}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {failure.failedAt === null ? (
                    tRadar('unknown')
                  ) : (
                    <Instant iso={failure.failedAt} format={format} />
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </SectionCard>
  );
}
