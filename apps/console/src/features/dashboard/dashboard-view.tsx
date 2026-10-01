'use client';

import { Alert, AlertDescription, AlertTitle, PageHeader, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { AutoRefreshBar, useAutoRefresh } from '@/components/feedback/auto-refresh-bar';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { PipelineActionsPanel } from '@/features/pipeline-actions/pipeline-actions-panel';
import { useHasModule } from '@/lib/access/context';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { polling, REFRESH_INTERVALS } from '@/lib/polling';

import { ArchiveCard } from './archive-card';
import { FacetCard } from './facet-card';
import { HistogramCard } from './histogram-card';
import { NoticeStats } from './notice-stats';
import { OrganizationsCard } from './organizations-card';
import { PendingReviewCallout } from './pending-review-callout';
import { SyncHealthCard } from './sync-health-card';

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-[5.5rem] rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-72 rounded-xl xl:col-span-2" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  );
}

/** The dashboard (L-44): figures, freshness, sync health, archive progress; polls every 30 s. */
export function DashboardView() {
  const t = useTranslations('consoleDashboard');
  const tNav = useTranslations('consoleLayout');
  const api = useApi();
  const format = useFormat();
  const refresh = useAutoRefresh();
  const canIngest = useHasModule('ingestion');
  const canReview = useHasModule('organizations');
  const query = useQuery({
    queryKey: queryKeys.overview,
    queryFn: ({ signal }) => api.console.overview({ signal }),
    ...polling(REFRESH_INTERVALS.dashboard, refresh.enabled),
  });

  const header = (
    <PageHeader
      eyebrow={tNav('navGroup.overview')}
      title={t('title')}
      description={t('description')}
      actions={
        <AutoRefreshBar
          updatedAt={query.dataUpdatedAt}
          intervalMs={REFRESH_INTERVALS.dashboard}
          enabled={refresh.enabled}
          onToggle={refresh.toggle}
          onRefresh={() => void query.refetch()}
          refreshing={query.isFetching}
        />
      }
    />
  );

  if (query.data === undefined) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <DashboardSkeleton />
        )}
      </div>
    );
  }

  const data = query.data;
  const now = query.dataUpdatedAt;

  return (
    <div className="flex flex-col gap-4">
      {header}
      {query.isError ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {data.freshness.stale ? (
        <Alert variant="destructive" role="alert">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{t('stale.title')}</AlertTitle>
          <AlertDescription>
            {data.freshness.minutesSinceSync === null
              ? t('stale.never')
              : t('stale.body', { minutes: data.freshness.minutesSinceSync })}
          </AlertDescription>
        </Alert>
      ) : null}
      <PendingReviewCallout pending={data.organizations.pending} canReview={canReview} />
      <NoticeStats notices={data.notices} freshness={data.freshness} format={format} now={now} />
      <div className="grid gap-4 xl:grid-cols-3">
        <HistogramCard perYear={data.perYear} format={format} className="xl:col-span-2" />
        <OrganizationsCard organizations={data.organizations} format={format} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SyncHealthCard
          health={data.syncHealth}
          format={format}
          now={now}
          canOpenRuns={canIngest}
        />
        <ArchiveCard archive={data.archive} format={format} canManage={canIngest} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <FacetCard
          title={t('facets.countries')}
          rows={data.topCountries}
          total={data.notices.total}
          group="country"
          format={format}
        />
        <FacetCard
          title={t('facets.methods')}
          rows={data.procurementMethods}
          total={data.notices.total}
          group="procurementMethod"
          format={format}
        />
        <FacetCard
          title={t('facets.types')}
          rows={data.noticeTypes}
          total={data.notices.total}
          group="noticeType"
          format={format}
        />
      </div>
      <PipelineActionsPanel />
    </div>
  );
}
