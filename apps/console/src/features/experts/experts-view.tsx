'use client';

import { Button, cn, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useId, useState } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import {
  CLEAR_FILTERS,
  countActiveFilters,
  DIRECTORY_PARAMS,
  toListQuery,
} from './directory-params';
import { DirectoryFilterPanel } from './directory-filters';
import { FiltersToggle, SortSelect } from './directory-toolbar';
import { useExpertColumns } from './expert-columns';

/**
 * The expert directory (L-52): every filter of the product directory, kept in the URL,
 * with counts per value under the other filters, and the operator's row actions.
 */
export function ExpertsView() {
  const t = useTranslations('consoleExperts');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const panelId = useId();
  const [params, setParams] = useUrlParams(DIRECTORY_PARAMS);
  const activeCount = countActiveFilters(params);
  // A shared link with filters opens with the panel showing what is applied.
  const [panelOpen, setPanelOpen] = useState(activeCount > 0);
  const listQuery = toListQuery(params);
  const query = useQuery({
    queryKey: queryKeys.experts.list(listQuery),
    queryFn: ({ signal }) => api.console.experts.list(listQuery, { signal }),
    placeholderData: keepPreviousData,
  });
  const columns = useExpertColumns(format);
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
  const filtered = activeCount > 0 || params.q !== undefined;
  const clear = () => {
    setParams(CLEAR_FILTERS);
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('directory.title')}
        description={t('directory.description')}
        actions={
          <Button asChild size="sm">
            <Link href="/experts/new">
              <PlusIcon aria-hidden="true" />
              {t('directory.add')}
            </Link>
          </Button>
        }
      />
      <FilterBar active={filtered} onClear={clear}>
        <SearchFilter
          label={t('directory.search')}
          placeholder={t('directory.searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SortSelect
          value={params.sort ?? 'name'}
          onChange={(sort) => {
            setParams({ sort: sort === 'name' ? undefined : sort });
          }}
        />
        <FiltersToggle
          open={panelOpen}
          controls={panelId}
          activeCount={activeCount}
          onToggle={() => {
            setPanelOpen((open) => !open);
          }}
        />
      </FilterBar>
      <div
        className={cn('grid items-start gap-4', panelOpen && 'lg:grid-cols-[19rem_minmax(0,1fr)]')}
      >
        {panelOpen ? (
          <DirectoryFilterPanel id={panelId} params={params} onChange={setParams} />
        ) : null}
        <div className="flex min-w-0 flex-col gap-3">
          {query.isError && data !== undefined ? (
            <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
          ) : null}
          {query.isError && data === undefined ? (
            <QueryError error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <DataTable
              caption={t('directory.caption')}
              columns={columns}
              data={data?.items ?? []}
              getRowId={(row) => row.id}
              loading={query.isPending || query.isPlaceholderData}
              loadingLabel={tList('loading')}
              pagination={pagination}
              summary={summary}
              emptyState={
                filtered ? (
                  <EmptyState
                    title={t('directory.empty')}
                    description={t('directory.emptyHint')}
                    action={
                      <Button variant="outline" size="sm" onClick={clear}>
                        {tList('clear')}
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState title={t('directory.emptyDirectory')} />
                )
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
