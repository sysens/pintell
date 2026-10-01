'use client';

import { type ConsoleSummary, REVIEW_STATUSES, type ReviewStatus } from '@pintell/contracts';
import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { InboxIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { useFormat, type Formatters } from '@/lib/format/use-format';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { ConfidenceValue, ReviewStatusBadge } from '../shared/requirement-badges';
import { useSummaryList } from './use-summaries';

const ALL_STATUSES = 'all';
const DEFAULT_STATUS: ReviewStatus = 'pending';
const PARAMS = {
  status: enumParam([...REVIEW_STATUSES, ALL_STATUSES]),
  q: textParam,
  page: pageParam,
};
const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

export function summaryHref(noticeId: string): string {
  return `/review/summaries/${encodeURIComponent(noticeId)}`;
}

function useSummaryColumns(format: Formatters): ColumnDef<ConsoleSummary>[] {
  const t = useTranslations('consoleReview.summaries.list');
  const tShared = useTranslations('consoleReview.shared');
  return useMemo(
    (): ColumnDef<ConsoleSummary>[] => [
      {
        id: 'notice',
        header: t('notice'),
        cell: ({ row }) => (
          <div className="flex max-w-md min-w-60 flex-col gap-0.5">
            <Link
              href={summaryHref(row.original.noticeId)}
              className="text-foreground line-clamp-2 font-semibold underline-offset-4 hover:underline"
            >
              {row.original.noticeTitle === '' ? tShared('untitled') : row.original.noticeTitle}
            </Link>
            <span className="text-muted-foreground font-mono text-xs">{row.original.noticeId}</span>
          </div>
        ),
      },
      {
        id: 'confidence',
        header: t('confidence'),
        meta: NUMERIC,
        cell: ({ row }) =>
          row.original.extractionConfidence === null ? (
            t('noConfidence')
          ) : (
            <ConfidenceValue value={row.original.extractionConfidence} format={format} />
          ),
      },
      {
        id: 'rows',
        header: t('rows'),
        cell: ({ row }) => (
          <span className="text-xs whitespace-nowrap">
            {t('rowsValue', {
              criteria: row.original.evaluationCriteria,
              documents: row.original.requiredDocuments,
            })}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => <ReviewStatusBadge status={row.original.reviewStatus} />,
      },
      {
        id: 'updated',
        header: t('updated'),
        cell: ({ row }) => (
          <time dateTime={row.original.updatedAt} className="whitespace-nowrap">
            {format.dateTime(row.original.updatedAt)}
          </time>
        ),
      },
    ],
    [t, tShared, format],
  );
}

/**
 * The scope-summary review queue (L-31): readings whose pass was below the confidence
 * threshold — summary, evaluation criteria and required documents together — oldest
 * first, until an operator approves, corrects or rejects them.
 */
export function SummariesView() {
  const t = useTranslations('consoleReview.summaries.list');
  const tEnums = useTranslations('enums.reviewStatus');
  const tList = useTranslations('consoleLayout.list');
  const format = useFormat();
  const columns = useSummaryColumns(format);
  const [params, setParams] = useUrlParams(PARAMS);
  const status = params.status ?? DEFAULT_STATUS;
  const listParams = {
    reviewStatus: status === ALL_STATUSES ? undefined : [status],
    q: params.q,
    page: params.page,
  };
  const query = useSummaryList(listParams);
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
          <Button asChild variant="outline" size="sm">
            <Link href="/review/queue">
              <InboxIcon aria-hidden="true" />
              {t('requirementQueue')}
            </Link>
          </Button>
        }
      />
      <FilterBar
        active={params.status !== undefined || params.q !== undefined}
        onClear={() => {
          setParams({ status: undefined, q: undefined });
        }}
      >
        <SelectFilter
          label={t('status')}
          value={status === ALL_STATUSES ? undefined : status}
          options={REVIEW_STATUSES.map((value) => ({ value, label: tEnums(value) }))}
          onChange={(next) => {
            setParams({ status: next ?? ALL_STATUSES });
          }}
        />
        <SearchFilter
          label={t('search')}
          placeholder={t('searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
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
          getRowId={(row) => row.noticeId}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={
            <EmptyState title={status === DEFAULT_STATUS ? t('queueEmpty') : t('empty')} />
          }
        />
      )}
    </div>
  );
}
