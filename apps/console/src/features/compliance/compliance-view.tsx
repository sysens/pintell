'use client';

import { PageHeader, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

import { AutoRefreshBar, useAutoRefresh } from '@/components/feedback/auto-refresh-bar';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { useCanOpen } from '@/features/content-shared/content-links';
import { useContentFormat } from '@/features/content-shared/format';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

import { ComplianceAlerts, CoverageCard } from './coverage-card';
import { ExtractCard } from './extract-card';
import { QualityCard } from './quality-card';
import { RecentRunsCard } from './recent-runs';
import { COMPLIANCE_REFRESH, complianceRefreshInterval } from './refresh-interval';
import { RunTotalsCard, SettingsCard } from './settings-cards';

function ComplianceSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-40" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

/**
 * Compliance extraction (L-46): is every open focus notice read, how extraction is
 * configured, what it cost, and manual triggers. Polls fast while a run is in flight or
 * right after a trigger, slowly otherwise, and not at all in a background tab.
 */
export function ComplianceView() {
  const t = useTranslations('consolePipeline.compliance');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const canOpen = useCanOpen();
  const refresh = useAutoRefresh();
  const [fastUntil, setFastUntil] = useState(0);
  const query = useQuery({
    queryKey: queryKeys.compliance,
    queryFn: ({ signal }) => api.console.complianceStatus({ signal }),
    refetchInterval: (current) =>
      complianceRefreshInterval({
        enabled: refresh.enabled,
        data: current.state.data,
        fastUntil,
        now: Date.now(),
      }),
    refetchIntervalInBackground: false,
  });
  const onQueued = useCallback(() => {
    setFastUntil(Date.now() + COMPLIANCE_REFRESH.afterTrigger);
  }, []);
  // The cadence the bar announces, judged at the time of the last answer.
  const shown = complianceRefreshInterval({
    enabled: true,
    data: query.data,
    fastUntil,
    now: query.dataUpdatedAt,
  });
  const data = query.data;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <AutoRefreshBar
            updatedAt={query.dataUpdatedAt}
            intervalMs={shown === false ? COMPLIANCE_REFRESH.slow : shown}
            enabled={refresh.enabled}
            onToggle={refresh.toggle}
            onRefresh={() => void query.refetch()}
            refreshing={query.isFetching}
          />
        }
      />
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {data === undefined ? (
        query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <ComplianceSkeleton />
        )
      ) : (
        <>
          <ComplianceAlerts status={data} content={content} />
          <CoverageCard status={data} format={format} content={content} />
          {data.quality === undefined ? null : (
            <QualityCard
              quality={data.quality}
              spending={data.spending}
              format={format}
              content={content}
            />
          )}
          <div className="grid gap-4 xl:grid-cols-2">
            <SettingsCard status={data} format={format} />
            <RunTotalsCard
              status={data}
              format={format}
              content={content}
              canReview={canOpen('review')}
            />
          </div>
          <ExtractCard status={data} format={format} onQueued={onQueued} />
          <RecentRunsCard runs={data.recentRuns} format={format} content={content} />
        </>
      )}
    </div>
  );
}
