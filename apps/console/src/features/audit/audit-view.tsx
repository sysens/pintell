'use client';

import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { LoaderCircleIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { FilterBar } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useConsoleAccess } from '@/lib/access/context';
import { useFormat } from '@/lib/format/use-format';
import type { ParamPatch } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { useAuditColumns } from './audit-columns';
import { AuditFilterForm } from './audit-filter-form';
import {
  AUDIT_FILTER_KEYS,
  AUDIT_PARAMS,
  toAuditQuery,
  type AuditFilters,
  type AuditQuery,
} from './audit-filters';

const FIRST_PAGE: string | null = null;
const NO_QUERY: AuditQuery = {};

/** Every filter key, set to the given values and cleared otherwise. */
function replaceAll(filters: AuditFilters): ParamPatch<typeof AUDIT_PARAMS> {
  const patch: ParamPatch<typeof AUDIT_PARAMS> = {};
  for (const key of AUDIT_FILTER_KEYS) {
    patch[key] = filters[key];
  }
  return patch;
}

/** The audit log (module `audit`): newest first, filtered in the URL, loaded page by page. */
export function AuditView() {
  const t = useTranslations('consoleAudit.list');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const access = useConsoleAccess();
  const [filters, setFilters] = useUrlParams(AUDIT_PARAMS);
  const mapped = toAuditQuery(filters);
  const listQuery = mapped.ok ? mapped.query : null;
  const query = useInfiniteQuery({
    queryKey: queryKeys.audit.list(listQuery ?? NO_QUERY),
    queryFn: ({ pageParam, signal }) =>
      api.console.audit.list(
        pageParam === null ? (listQuery ?? NO_QUERY) : { ...listQuery, cursor: pageParam },
        { signal },
      ),
    initialPageParam: FIRST_PAGE,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    // A backwards date range is explained next to the dates and never sent.
    enabled: listQuery !== null,
  });
  const onFilter = useCallback(
    (patch: AuditFilters) => {
      setFilters(patch);
    },
    [setFilters],
  );
  const columns = useAuditColumns({ format, now: query.dataUpdatedAt, access, onFilter });
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = AUDIT_FILTER_KEYS.some((key) => filters[key] !== undefined);

  const footer =
    rows.length === 0 ? undefined : (
      <div className="flex flex-wrap items-center gap-3">
        <span aria-live="polite">{t('loaded', { count: rows.length })}</span>
        {query.hasNextPage ? (
          <Button
            variant="outline"
            size="sm"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? (
              <>
                <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
                {t('loadingMore')}
              </>
            ) : (
              t('loadMore')
            )}
          </Button>
        ) : (
          <span>{t('end')}</span>
        )}
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('title')} description={t('description')} />
      <FilterBar
        active={filtered}
        onClear={() => {
          setFilters(replaceAll({}));
        }}
      >
        <AuditFilterForm
          filters={filters}
          onApply={(next) => {
            setFilters(replaceAll(next));
          }}
        />
      </FilterBar>
      {listQuery === null ? null : (
        <>
          {query.isError && rows.length > 0 ? (
            <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
          ) : null}
          {query.isError && rows.length === 0 ? (
            <QueryError error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <DataTable
              caption={t('caption')}
              columns={columns}
              data={rows}
              getRowId={(row) => row.id}
              loading={query.isPending || (query.isFetching && !query.isFetchingNextPage)}
              loadingLabel={tList('loading')}
              summary={footer}
              emptyState={<EmptyState title={t('empty')} />}
            />
          )}
        </>
      )}
    </div>
  );
}
