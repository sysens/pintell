'use client';

import {
  SYNC_RUN_STATUSES,
  SYNC_RUN_TRIGGERS,
  SYNCED_SOURCES,
  type SyncRunListResponse,
} from '@pintell/contracts';
import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RefreshCwIcon, WrenchIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { PipelineActionsPanel } from '@/features/pipeline-actions/pipeline-actions-panel';
import { usePipelineActions } from '@/features/pipeline-actions/use-pipeline-actions';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { pollWhile } from '@/lib/polling';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { LastRunBanner } from './last-run-banner';
import { MirrorCard } from './mirror-card';
import { useSyncRunColumns } from './sync-run-columns';

const PARAMS = {
  source: enumParam(SYNCED_SOURCES),
  status: enumParam(SYNC_RUN_STATUSES),
  trigger: enumParam(SYNC_RUN_TRIGGERS),
  q: textParam,
  page: pageParam,
};

const hasRunningRun = (data: SyncRunListResponse) =>
  data.items.some((run) => run.status === 'running');

/**
 * Sync runs (L-45, legacy `SyncRunsPage`): the audit trail of every listing walk, the
 * newest run in a sentence, a sync-now button, and filters by source, status, trigger and
 * error text. Refreshed while a run is running.
 */
export function SyncRunsView() {
  const t = useTranslations('consoleIngestion.syncRuns');
  const tSource = useTranslations('enums.sourceShort');
  const tStatus = useTranslations('enums.syncRunStatus');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const columns = useSyncRunColumns(format);
  const actions = usePipelineActions();
  const [params, setParams] = useUrlParams(PARAMS);
  const listQuery = {
    ...params,
    status: params.status === undefined ? undefined : [params.status],
    trigger: params.trigger === undefined ? undefined : [params.trigger],
  };
  const query = useQuery({
    queryKey: queryKeys.syncRuns.list(listQuery),
    queryFn: ({ signal }) => api.console.syncRuns(listQuery, { signal }),
    placeholderData: keepPreviousData,
    refetchInterval: pollWhile(hasRunningRun),
  });
  const data = query.data;
  const onSearch = useCallback(
    (q: string | undefined) => {
      setParams({ q }, { history: 'replace' });
    },
    [setParams],
  );
  const { pagination, summary } = useListPagination(
    data === undefined ? undefined : { ...data, count: data.items.length },
    (page) => {
      setParams({ page });
    },
  );
  const latest = data?.page === 1 ? data.items[0] : undefined;
  const filtered = [params.source, params.status, params.trigger, params.q].some(
    (value) => value !== undefined,
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <>
            <ConfirmActionButton
              mutation={actions.sync}
              variables={{ source: 'worldbank' }}
              icon={<RefreshCwIcon aria-hidden="true" />}
              label={t('syncNow')}
              title={t('syncNowTitle')}
              description={t('syncNowBody')}
            />
            <Button asChild variant="outline" size="sm">
              <Link href="/ingestion/operations">
                <WrenchIcon aria-hidden="true" />
                {t('operations')}
              </Link>
            </Button>
          </>
        }
      />
      {latest === undefined ? null : <LastRunBanner run={latest} format={format} />}
      <MirrorCard format={format} />
      <FilterBar
        active={filtered}
        onClear={() => {
          setParams({ source: undefined, status: undefined, trigger: undefined, q: undefined });
        }}
      >
        <SearchFilter
          label={t('errorSearch')}
          placeholder={t('errorSearchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SelectFilter
          label={t('source')}
          value={params.source}
          options={SYNCED_SOURCES.map((value) => ({ value, label: tSource(value) }))}
          onChange={(source) => {
            setParams({ source });
          }}
        />
        <SelectFilter
          label={t('status')}
          value={params.status}
          options={SYNC_RUN_STATUSES.map((value) => ({ value, label: tStatus(value) }))}
          onChange={(status) => {
            setParams({ status });
          }}
        />
        <SelectFilter
          label={t('trigger')}
          value={params.trigger}
          options={SYNC_RUN_TRIGGERS.map((value) => ({ value, label: t(`triggers.${value}`) }))}
          onChange={(trigger) => {
            setParams({ trigger });
          }}
        />
      </FilterBar>
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {query.isError && data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.id}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={<EmptyState title={t('empty')} />}
        />
      )}
      <p className="text-muted-foreground text-xs">{t('legend')}</p>
      <PipelineActionsPanel />
    </div>
  );
}
