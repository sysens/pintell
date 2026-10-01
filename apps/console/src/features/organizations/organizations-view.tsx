'use client';

import {
  ACCOUNT_TYPES,
  type ConsoleOrganization,
  ORGANIZATION_STATUSES,
  PLANS,
} from '@pintell/contracts';
import { DataTable, EmptyState, PageHeader, StatTile } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Building2Icon, CircleCheckIcon, CircleXIcon, ClockIcon, CoinsIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

import { pageSizeParam, useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { BulkReviewBar } from './bulk-review-bar';
import {
  ALL_STATUSES,
  CLEARED_FILTERS,
  effectiveStatus,
  isFiltered,
  isReviewQueue,
  listParams as toListParams,
  STATUS_PARAM_VALUES,
} from './list-status';
import { useOrganizationColumns } from './organization-columns';

const PARAMS = {
  status: enumParam(STATUS_PARAM_VALUES),
  plan: enumParam(PLANS),
  type: enumParam(ACCOUNT_TYPES),
  q: textParam,
  page: pageParam,
  size: pageSizeParam,
};

const NO_ROWS: ConsoleOrganization[] = [];

/**
 * Organization list (L-51) with status/plan/account-type/text filters kept in the URL. It opens on the
 * organizations awaiting review, and each row can be confirmed or rejected in place or
 * ticked for one decision over several (legacy console and Django admin actions).
 */
export function OrganizationsView() {
  const t = useTranslations('consoleOrganizations');
  const tEnums = useTranslations('enums');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const [params, setParams] = useUrlParams(PARAMS);
  const status = effectiveStatus(params);
  const listParams = toListParams(params);
  const query = useQuery({
    queryKey: queryKeys.organizations.list(listParams),
    queryFn: ({ signal }) => api.console.organizations.list(listParams, { signal }),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  const rows = data?.items ?? NO_ROWS;
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const selected = rows.filter((row) => ticked.has(row.id));
  const clearSelection = useCallback(() => {
    setTicked(new Set());
  }, []);
  const columns = useOrganizationColumns(format);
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
    (size) => {
      setParams({ size });
    },
  );
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('list.title')}
        description={t('list.description')}
        stats={
          data === undefined ? null : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
              <StatTile
                icon={<Building2Icon />}
                label={t('summary.total')}
                value={format.number(data.summary.total)}
              />
              <StatTile
                icon={<ClockIcon />}
                label={t('summary.pending')}
                value={format.number(data.summary.pending)}
              />
              <StatTile
                icon={<CircleCheckIcon />}
                label={t('summary.confirmed')}
                value={format.number(data.summary.confirmed)}
              />
              <StatTile
                icon={<CircleXIcon />}
                label={t('summary.rejected')}
                value={format.number(data.summary.rejected)}
              />
              <StatTile
                icon={<CoinsIcon />}
                label={t('summary.tokens', { period: format.period(data.summary.period) })}
                value={format.number(data.summary.tokensThisPeriod)}
                description={t('summary.requests', {
                  count: data.summary.requestsThisPeriod,
                  period: format.period(data.summary.period),
                })}
              />
            </div>
          )
        }
      />
      <FilterBar
        active={isFiltered(params)}
        onClear={() => {
          setParams(CLEARED_FILTERS);
        }}
      >
        <SearchFilter
          label={t('list.search')}
          placeholder={t('list.searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SelectFilter
          label={t('list.status')}
          value={status === ALL_STATUSES ? undefined : status}
          options={ORGANIZATION_STATUSES.map((value) => ({
            value,
            label: tEnums(`organizationStatus.${value}`),
          }))}
          onChange={(next) => {
            setParams({ status: next ?? ALL_STATUSES });
          }}
        />
        <SelectFilter
          label={t('list.plan')}
          value={params.plan}
          options={PLANS.map((value) => ({ value, label: tEnums(`plan.${value}`) }))}
          onChange={(plan) => {
            setParams({ plan });
          }}
        />
        <SelectFilter
          label={t('list.accountType')}
          value={params.type}
          options={ACCOUNT_TYPES.map((value) => ({
            value,
            label: tEnums(`accountType.${value}`),
          }))}
          onChange={(type) => {
            setParams({ type });
          }}
        />
      </FilterBar>
      <BulkReviewBar selected={selected} onClear={clearSelection} />
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {query.isError && data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('list.caption')}
          columns={columns}
          data={rows}
          getRowId={(row) => row.id}
          selection={{
            selected: ticked,
            onSelectedChange: setTicked,
            labels: {
              page: t('list.selectPage'),
              row: (row) => t('list.selectRow', { name: row.name }),
            },
          }}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={
            <EmptyState title={isReviewQueue(params) ? t('list.queueEmpty') : t('list.empty')} />
          }
        />
      )}
    </div>
  );
}
