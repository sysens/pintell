'use client';

import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { InboxIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { AUDIT_PARAMS, toRequirementQuery } from './audit-params';
import { useRequirementColumns } from './requirement-columns';
import { RequirementFilters } from './requirement-filters';

/**
 * The requirements audit (L-47): what the extraction produced, row by row, with every
 * grounding state and review status, and the quote each requirement was read from.
 */
export function RequirementsView() {
  const t = useTranslations('consoleReview.requirements');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const [params, setParams] = useUrlParams(AUDIT_PARAMS);
  const query = toRequirementQuery(params);
  const list = useQuery({
    queryKey: queryKeys.requirements.list(query),
    queryFn: ({ signal }) => api.console.requirements.list(query, { signal }),
    placeholderData: keepPreviousData,
  });
  const onNarrowNotice = useCallback(
    (noticeId: string) => {
      setParams({ noticeId });
    },
    [setParams],
  );
  const onNarrowDocument = useCallback(
    (documentId: string) => {
      setParams({ documentId });
    },
    [setParams],
  );
  const columns = useRequirementColumns({ format, onNarrowNotice, onNarrowDocument });
  const data = list.data;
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
          <Button asChild variant="outline" size="sm">
            <Link href="/review/queue">
              <InboxIcon aria-hidden="true" />
              {t('openQueue')}
            </Link>
          </Button>
        }
      />
      <RequirementFilters params={params} setParams={setParams} />
      {list.isError && data !== undefined ? (
        <StaleDataNotice error={list.error} updatedAt={list.dataUpdatedAt} />
      ) : null}
      {list.isError && data === undefined ? (
        <QueryError error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.id}
          loading={list.isPending || list.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={<EmptyState title={t('empty')} />}
        />
      )}
    </div>
  );
}
