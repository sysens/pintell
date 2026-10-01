'use client';

import type { ConsoleIndexStatus } from '@pintell/contracts';
import { Alert, AlertDescription, AlertTitle, PageHeader, Skeleton, StatTile } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import {
  BoxesIcon,
  CircleDashedIcon,
  ClockIcon,
  SparklesIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { AutoRefreshBar, useAutoRefresh } from '@/components/feedback/auto-refresh-bar';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { useContentFormat, type ContentFormatters } from '@/features/content-shared/format';
import { IndexStatusBadge } from '@/features/content-shared/status-badges';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat, type Formatters } from '@/lib/format/use-format';
import { polling } from '@/lib/polling';

import { ArchiveCoverageCard, BreakdownCard, IndexConfigCard } from './index-cards';
import { IndexFailuresCard } from './index-failures';
import { IndexOperationsCard } from './index-operations';

/** The figures move only while indexing jobs run; half a minute is enough to follow them. */
const INDEX_REFRESH_MS = 30_000;

function IndexReport({
  report,
  format,
  content,
}: {
  report: ConsoleIndexStatus;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.searchIndex');
  const tType = useTranslations('enums.chunkSourceType');
  const { chunks } = report;
  return (
    <>
      {report.enabled ? null : (
        <Alert variant="warning" role="status">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{t('disabled.title')}</AlertTitle>
          <AlertDescription>{t('disabled.body')}</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          icon={<BoxesIcon />}
          label={t('stats.chunks')}
          value={format.number(chunks.total)}
        />
        <StatTile
          icon={<SparklesIcon />}
          label={t('stats.embedded')}
          value={format.number(chunks.embedded)}
          description={t('stats.embeddedHint', {
            percent: content.percent(chunks.embedded, chunks.total),
          })}
        />
        <StatTile
          icon={<CircleDashedIcon />}
          label={t('stats.stale')}
          value={format.number(chunks.stale)}
          description={t('stats.staleHint')}
        />
        <StatTile
          icon={<ClockIcon />}
          label={t('stats.lastIndexed')}
          value={
            report.lastIndexedAt === null ? (
              t('stats.never')
            ) : (
              <time
                dateTime={report.lastIndexedAt}
                className="text-base font-semibold tracking-normal"
              >
                {format.dateTime(report.lastIndexedAt)}
              </time>
            )
          }
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <IndexConfigCard report={report} format={format} />
        <ArchiveCoverageCard report={report} format={format} content={content} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <BreakdownCard
          title={t('breakdown.byStatus')}
          heading={t('breakdown.status')}
          rows={report.sourcesByStatus.map((bucket) => ({
            key: bucket.value,
            label: <IndexStatusBadge status={bucket.value} />,
            count: bucket.count,
          }))}
          format={format}
          content={content}
        />
        <BreakdownCard
          title={t('breakdown.byType')}
          heading={t('breakdown.sourceType')}
          rows={report.chunksBySourceType.map((bucket) => ({
            key: bucket.value,
            label: tType(bucket.value),
            count: bucket.count,
          }))}
          format={format}
          content={content}
        />
      </div>
      <IndexFailuresCard failures={report.failed} format={format} />
      <IndexOperationsCard report={report} format={format} />
    </>
  );
}

/**
 * The retrieval index (L-47) as PostgreSQL reports it: chunks, coverage of the archive,
 * breakdowns, recent failures and similar-award coverage, with the operator's re-index
 * (dry run first: embedding is metered) and bulk neighbour runs.
 */
export function SearchIndexView() {
  const t = useTranslations('consolePipeline.searchIndex');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const refresh = useAutoRefresh();
  const query = useQuery({
    queryKey: queryKeys.index,
    queryFn: ({ signal }) => api.console.indexStatus({ signal }),
    ...polling(INDEX_REFRESH_MS, refresh.enabled),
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
            intervalMs={INDEX_REFRESH_MS}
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
          <div className="flex flex-col gap-4" aria-hidden="true">
            <Skeleton className="h-24" />
            <Skeleton className="h-56" />
            <Skeleton className="h-48" />
          </div>
        )
      ) : (
        <IndexReport report={data} format={format} content={content} />
      )}
    </div>
  );
}
