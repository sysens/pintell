'use client';

import type { ConsoleRadarStatus } from '@pintell/contracts';
import { PageHeader, Skeleton, StatTile } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { type Formatters, useFormat } from '@/lib/format/use-format';

import { CoverageCard, IsrCard, ListsCard } from './radar-data-cards';
import { RadarStatusAlerts } from './radar-status-alerts';
import { SweepCard, SweepStateBadge } from './radar-sweep-card';

/** The radar moves once a day; five minutes keeps an open tab honest without load. */
const REFRESH_MS = 5 * 60_000;

/** How long sanction checks still screen against the list, or since when they stopped. */
function SanctionsHint({ status, format }: { status: ConsoleRadarStatus; format: Formatters }) {
  const t = useTranslations('consolePipeline.radar.tiles');
  const { daysLeft, stopsOn } = status.sanctions;
  if (daysLeft === null || stopsOn === null) {
    return null;
  }
  if (daysLeft < 0) {
    return t('stopped', { date: format.calendarDate(stopsOn) });
  }
  return daysLeft === 0 ? t('lastDay') : t('daysLeft', { days: daysLeft });
}

function RadarTiles({ status, format }: { status: ConsoleRadarStatus; format: Formatters }) {
  const t = useTranslations('consolePipeline.radar.tiles');
  const { sweep, sanctions, panel, alerts } = status;
  const now = Date.parse(status.checkedAt);
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatTile
        label={t('lastSweep')}
        value={sweep.last === null ? t('noSweep') : format.relative(sweep.last.startedAt, now)}
        description={<SweepStateBadge state={sweep.state} />}
        className={sweep.state === 'missed' ? 'border-destructive' : undefined}
      />
      <StatTile
        label={t('sanctions')}
        value={sanctions.confirmedAt === null ? t('noList') : format.date(sanctions.confirmedAt)}
        description={<SanctionsHint status={status} format={format} />}
        className={sanctions.stale ? 'border-destructive' : undefined}
      />
      <StatTile
        label={t('panel')}
        value={panel.fetchedAt === null ? t('noPanel') : format.date(panel.fetchedAt)}
        description={t('cases', { count: panel.cases })}
        className={panel.stale ? 'border-warning' : undefined}
      />
      <StatTile
        label={t('alerts', { days: alerts.windowDays })}
        value={format.number(alerts.notifications)}
        description={t('alertsHint', {
          tenders: alerts.tenders,
          organizations: alerts.organizations,
        })}
      />
    </div>
  );
}

/**
 * The tender risk radar in production (docs/RADAR.md): did the daily sweep run, how
 * many results are current, which ISRs could not be read, and how old the debarment
 * list and the Inspection Panel register are. Problems are stated first.
 */
export function RadarStatusView() {
  const t = useTranslations('consolePipeline.radar');
  const api = useApi();
  const format = useFormat();
  const query = useQuery({
    queryKey: queryKeys.radarStatus,
    queryFn: ({ signal }) => api.console.radarStatus({ signal }),
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
  });
  const data = query.data;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          data === undefined ? undefined : (
            <p className="text-muted-foreground text-xs">
              {t('checkedAt', { time: format.dateTime(data.checkedAt) })}
            </p>
          )
        }
      />
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {data === undefined ? (
        query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <div className="flex flex-col gap-4" aria-hidden="true">
            <Skeleton className="h-24" />
            <Skeleton className="h-64" />
          </div>
        )
      ) : (
        <>
          <RadarStatusAlerts status={data} format={format} />
          <RadarTiles status={data} format={format} />
          <div className="grid gap-4 xl:grid-cols-2">
            <SweepCard status={data} format={format} />
            <div className="flex flex-col gap-4">
              <CoverageCard status={data} format={format} />
              <ListsCard status={data} format={format} />
            </div>
          </div>
          <IsrCard status={data} format={format} />
        </>
      )}
    </div>
  );
}
