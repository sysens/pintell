'use client';

import type { OrganizationQuestion } from '@pintell/contracts';
import { Button, DataTable, EmptyState } from '@pintell/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import type { Formatters } from '@/lib/format/use-format';

const FIRST_PAGE: string | null = null;

function useQuestionColumns(format: Formatters): ColumnDef<OrganizationQuestion>[] {
  const t = useTranslations('consoleOrganizations.questions');
  const tValue = useTranslations('consoleLayout.value');
  return useMemo(
    () => [
      {
        id: 'asked',
        header: t('asked'),
        cell: ({ row }) => (
          <time dateTime={row.original.createdAt} className="whitespace-nowrap">
            {format.dateTime(row.original.createdAt)}
          </time>
        ),
      },
      {
        id: 'question',
        header: t('question'),
        cell: ({ row }) => (
          <div className="flex max-w-xl min-w-64 flex-col gap-0.5">
            <span className="break-words whitespace-pre-line">{row.original.text}</span>
            <span className="text-muted-foreground text-xs">{row.original.conversationTitle}</span>
          </div>
        ),
      },
      {
        id: 'member',
        header: t('member'),
        cell: ({ row }) => row.original.userName ?? t('unknownMember'),
      },
      {
        id: 'tokens',
        header: t('tokens'),
        meta: { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' },
        cell: ({ row }) => {
          const { inputTokens, outputTokens } = row.original;
          // No answer is a fact to notice (an interrupted turn), not a free question.
          if (inputTokens === null || outputTokens === null) {
            return <span className="text-muted-foreground">{t('unanswered')}</span>;
          }
          return format.number(inputTokens + outputTokens);
        },
      },
      {
        id: 'model',
        header: t('model'),
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.model ?? tValue('empty')}</span>
        ),
      },
    ],
    [t, tValue, format],
  );
}

/** Questions the organization's members asked, newest first, loaded page by page. */
export function QuestionHistory({
  organizationId,
  format,
}: {
  organizationId: string;
  format: Formatters;
}) {
  const t = useTranslations('consoleOrganizations.questions');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const columns = useQuestionColumns(format);
  const query = useInfiniteQuery({
    queryKey: queryKeys.organizations.questions(organizationId),
    queryFn: ({ pageParam, signal }) =>
      api.console.organizations.questions(
        organizationId,
        pageParam === null ? {} : { cursor: pageParam },
        { signal },
      ),
    initialPageParam: FIRST_PAGE,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
  const rows = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <SectionCard title={t('title')} description={t('description')} flush>
      {query.isError && rows.length === 0 ? (
        <div className="p-4">
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <>
          <DataTable
            caption={t('caption')}
            columns={columns}
            data={rows}
            getRowId={(row) => row.id}
            loading={query.isPending}
            loadingLabel={tList('loading')}
            skeletonRows={4}
            className="rounded-none border-0 shadow-none"
            emptyState={<EmptyState title={t('empty')} className="border-0" />}
          />
          {rows.length === 0 ? null : (
            <div className="flex items-center justify-center border-t p-3">
              {query.hasNextPage ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {t('loadMore')}
                </Button>
              ) : (
                <p className="text-muted-foreground text-xs">{t('end')}</p>
              )}
            </div>
          )}
        </>
      )}
    </SectionCard>
  );
}
