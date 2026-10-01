'use client';

import { EXPLORER_SCOPES, type ExplorerProject } from '@pintell/contracts';
import { DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { explorerProjectHref } from '@/features/content-shared/links';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat, type Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { ExplorerBreadcrumb } from './explorer-breadcrumb';

/** Absent means the default `focus` scope; only `all` is written to the URL. */
const PARAMS = {
  q: textParam,
  country: textParam,
  scope: enumParam(EXPLORER_SCOPES),
  page: pageParam,
};

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

function useProjectColumns(format: Formatters): ColumnDef<ExplorerProject>[] {
  const t = useTranslations('consolePipeline.explorer.projects');
  const tValue = useTranslations('consoleLayout.value');
  const countryLabel = useUpstreamLabel('country');
  return useMemo(
    (): ColumnDef<ExplorerProject>[] => [
      {
        id: 'project',
        header: t('project'),
        cell: ({ row }) => (
          <div className="flex max-w-md min-w-60 flex-col gap-0.5">
            <Link
              href={explorerProjectHref(row.original.projectId)}
              className="text-foreground font-semibold underline-offset-4 hover:underline"
            >
              {row.original.name ?? row.original.projectId}
            </Link>
            <span className="text-muted-foreground font-mono text-xs">
              {row.original.projectId}
            </span>
          </div>
        ),
      },
      {
        id: 'country',
        header: t('country'),
        cell: ({ row }) =>
          row.original.country === null ? tValue('empty') : countryLabel(row.original.country),
      },
      {
        id: 'notices',
        header: t('notices'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.notices),
      },
      {
        id: 'open',
        header: t('openNotices'),
        meta: NUMERIC,
        cell: ({ row }) => (
          <span className={row.original.openNotices > 0 ? 'font-semibold' : undefined}>
            {format.number(row.original.openNotices)}
          </span>
        ),
      },
      {
        id: 'documents',
        header: t('documents'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.documents),
      },
      {
        id: 'requirements',
        header: t('requirements'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.requirements),
      },
      {
        id: 'latest',
        header: t('latest'),
        cell: ({ row }) =>
          row.original.latestPublishedOn === null ? (
            tValue('empty')
          ) : (
            <time dateTime={row.original.latestPublishedOn} className="whitespace-nowrap">
              {format.calendarDate(row.original.latestPublishedOn)}
            </time>
          ),
      },
    ],
    [t, tValue, countryLabel, format],
  );
}

/**
 * The explorer's way in from above (legacy D26): projects, aggregated from the notices
 * that name them, each leading to its notices, their documents and what was read from them.
 * It opens on the product's corpus (legacy `focus`): projects with an open opportunity in
 * the focus region; "All" answers why a project is missing, which is usually scope.
 */
export function ProjectsView() {
  const t = useTranslations('consolePipeline.explorer.projects');
  const tScope = useTranslations('consoleLayout.content.explorer');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const columns = useProjectColumns(format);
  const [params, setParams] = useUrlParams(PARAMS);
  const query = useQuery({
    queryKey: queryKeys.explorer.projects(params),
    queryFn: ({ signal }) => api.console.explorer.projects(params, { signal }),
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
    params.q !== undefined || params.country !== undefined || params.scope !== undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumb={<ExplorerBreadcrumb location={{ level: 'projects' }} />}
        title={t('title')}
        description={t('description')}
      />
      <FilterBar
        active={filtered}
        onClear={() => {
          setParams({ q: undefined, country: undefined, scope: undefined });
        }}
      >
        <SelectFilter
          label={tScope('scope')}
          value={params.scope === 'all' ? undefined : 'focus'}
          options={[{ value: 'focus', label: tScope('focus') }]}
          onChange={(scope) => {
            setParams({ scope: scope === undefined ? 'all' : undefined });
          }}
        />
        <SearchFilter
          label={t('search')}
          placeholder={t('searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SearchFilter
          label={t('country')}
          placeholder={t('countryPlaceholder')}
          value={params.country}
          onChange={onCountry}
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
          getRowId={(row) => row.projectId}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={<EmptyState title={filtered ? t('emptyFiltered') : t('empty')} />}
        />
      )}
    </div>
  );
}
