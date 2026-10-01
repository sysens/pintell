'use client';

import {
  PARTITION_KINDS,
  PARTITION_STATUSES,
  type PartitionListResponse,
} from '@pintell/contracts';
import { DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ListRestartIcon, PlayIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { usePipelineActions } from '@/features/pipeline-actions/use-pipeline-actions';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { pollWhile } from '@/lib/polling';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { ArchiveTiles } from './archive-tiles';
import { usePartitionColumns } from './partition-columns';
import { usePartitionActions } from './use-partition-actions';

const PARAMS = {
  status: enumParam(PARTITION_STATUSES),
  kind: enumParam(PARTITION_KINDS),
  q: textParam,
  page: pageParam,
};

const hasRunningPartition = (data: PartitionListResponse) =>
  data.items.some((partition) => partition.status === 'running');

/**
 * Archive backfill (L-02, L-45, legacy `BackfillPage`): the walk's progress tiles, the
 * next slice on demand, and each partition with its errors and rescan / reset / run.
 */
export function BackfillView() {
  const t = useTranslations('consoleIngestion.backfill');
  const tEnums = useTranslations('enums');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const actions = usePartitionActions();
  const pipeline = usePipelineActions();
  const columns = usePartitionColumns(format, actions);
  const [params, setParams] = useUrlParams(PARAMS);
  const listQuery = {
    ...params,
    status: params.status === undefined ? undefined : [params.status],
  };
  const query = useQuery({
    queryKey: queryKeys.partitions.list(listQuery),
    queryFn: ({ signal }) => api.console.partitions.list(listQuery, { signal }),
    placeholderData: keepPreviousData,
    refetchInterval: pollWhile(hasRunningPartition),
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

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <>
            <ConfirmActionButton
              mutation={pipeline.backfill}
              variables={{}}
              variant="default"
              icon={<PlayIcon aria-hidden="true" />}
              label={t('runNext')}
              title={t('runNextTitle')}
              description={t('runNextBody')}
            />
            <ConfirmActionButton
              mutation={actions.rescan}
              variables={undefined}
              icon={<ListRestartIcon aria-hidden="true" />}
              label={t('rescan')}
              title={t('rescanTitle')}
              description={t('rescanBody')}
            />
          </>
        }
      />
      <ArchiveTiles />
      <FilterBar
        active={params.status !== undefined || params.kind !== undefined || params.q !== undefined}
        onClear={() => {
          setParams({ status: undefined, kind: undefined, q: undefined });
        }}
      >
        <SearchFilter
          label={t('search')}
          placeholder={t('searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SelectFilter
          label={t('status')}
          value={params.status}
          options={PARTITION_STATUSES.map((value) => ({
            value,
            label: tEnums(`partitionStatus.${value}`),
          }))}
          onChange={(status) => {
            setParams({ status });
          }}
        />
        <SelectFilter
          label={t('kind')}
          value={params.kind}
          options={PARTITION_KINDS.map((value) => ({
            value,
            label: tEnums(`partitionKind.${value}`),
          }))}
          onChange={(kind) => {
            setParams({ kind });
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
    </div>
  );
}
