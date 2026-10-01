'use client';

import type { ConsoleNoticeListParams } from '@pintell/api-client';
import {
  NOTICE_PROVENANCES,
  NOTICE_SOURCES,
  TENDER_CATEGORIES,
  TENDER_STAGES,
  projectIdSchema,
} from '@pintell/contracts';
import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { IdFilter } from '@/features/content-shared/id-filter';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { schemaParam } from '@/lib/url-state/list-params';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { useNoticeColumns } from './notice-columns';
import { UpstreamFilters } from './upstream-filters';

const PARAMS = {
  q: textParam,
  source: enumParam(NOTICE_SOURCES),
  provenance: enumParam(NOTICE_PROVENANCES),
  stage: enumParam(TENDER_STAGES),
  category: enumParam(TENDER_CATEGORIES),
  country: textParam,
  projectId: schemaParam(projectIdSchema),
  noticeType: textParam,
  procurementMethod: textParam,
  page: pageParam,
};

/**
 * Notices (L-49), mirrored and entered by hand, newest first, with the size of their raw
 * and sanitised bodies. Operators add a tender the banks' feeds miss from here.
 */
export function NoticesView() {
  const t = useTranslations('consolePipeline.notices');
  const tEnums = useTranslations('enums');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const columns = useNoticeColumns(format);
  const [params, setParams] = useUrlParams(PARAMS);
  const listQuery: ConsoleNoticeListParams = params;
  const query = useQuery({
    queryKey: queryKeys.notices.list(listQuery),
    queryFn: ({ signal }) => api.console.notices.list(listQuery, { signal }),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  const onSearch = useCallback(
    (q: string | undefined) => {
      setParams({ q }, { history: 'replace' });
    },
    [setParams],
  );
  const onCountry = useCallback(
    (country: string | undefined) => {
      setParams({ country }, { history: 'replace' });
    },
    [setParams],
  );
  const { pagination, summary } = useListPagination(
    data === undefined ? undefined : { ...data, count: data.items.length },
    (page) => {
      setParams({ page });
    },
  );
  const filtered =
    params.q !== undefined ||
    params.source !== undefined ||
    params.provenance !== undefined ||
    params.stage !== undefined ||
    params.category !== undefined ||
    params.country !== undefined ||
    params.projectId !== undefined ||
    params.noticeType !== undefined ||
    params.procurementMethod !== undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('list.title')}
        description={t('list.description')}
        actions={
          <Button asChild size="sm">
            <Link href="/notices/new">
              <PlusIcon aria-hidden="true" />
              {t('list.add')}
            </Link>
          </Button>
        }
      />
      <FilterBar
        active={filtered}
        onClear={() => {
          setParams({
            q: undefined,
            source: undefined,
            provenance: undefined,
            stage: undefined,
            category: undefined,
            country: undefined,
            projectId: undefined,
            noticeType: undefined,
            procurementMethod: undefined,
          });
        }}
      >
        <SearchFilter
          label={t('list.search')}
          placeholder={t('list.searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SelectFilter
          label={t('list.source')}
          value={params.source}
          options={NOTICE_SOURCES.map((value) => ({
            value,
            label: tEnums(`sourceShort.${value}`),
          }))}
          onChange={(source) => {
            setParams({ source });
          }}
        />
        <SelectFilter
          label={t('list.provenance')}
          value={params.provenance}
          options={NOTICE_PROVENANCES.map((value) => ({
            value,
            label: tEnums(`provenance.${value}`),
          }))}
          onChange={(provenance) => {
            setParams({ provenance });
          }}
        />
        <SelectFilter
          label={t('list.stage')}
          value={params.stage}
          options={TENDER_STAGES.map((value) => ({ value, label: tEnums(`stage.${value}`) }))}
          onChange={(stage) => {
            setParams({ stage });
          }}
        />
        <SelectFilter
          label={t('list.category')}
          value={params.category}
          options={TENDER_CATEGORIES.map((value) => ({
            value,
            label: tEnums(`categoryShort.${value}`),
          }))}
          onChange={(category) => {
            setParams({ category });
          }}
        />
        <SearchFilter
          label={t('list.country')}
          placeholder={t('list.countryPlaceholder')}
          value={params.country}
          onChange={onCountry}
        />
        <IdFilter
          label={t('list.project')}
          placeholder={t('list.projectPlaceholder')}
          invalidMessage={t('list.projectInvalid')}
          schema={projectIdSchema}
          value={params.projectId}
          onChange={(projectId) => {
            setParams({ projectId });
          }}
        />
        <UpstreamFilters
          values={{ noticeType: params.noticeType, procurementMethod: params.procurementMethod }}
          onChange={setParams}
        />
      </FilterBar>
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {query.isError && data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('list.caption')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.id}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={<EmptyState title={filtered ? t('list.emptyFiltered') : t('list.empty')} />}
        />
      )}
    </div>
  );
}
