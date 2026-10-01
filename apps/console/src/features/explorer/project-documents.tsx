'use client';

import type { ConsoleDocument } from '@pintell/contracts';
import { Button, DataTable, EmptyState } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { SectionCard } from '@/components/data/section-card';
import { QueryError } from '@/components/feedback/query-error';
import { useCanOpen } from '@/features/content-shared/content-links';
import { useDocumentColumns } from '@/features/content-shared/document-columns';
import { useContentFormat } from '@/features/content-shared/format';
import { documentsHref, explorerDocumentHref } from '@/features/content-shared/links';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

/**
 * Every document the project's notices link, stored once each (legacy explorer project
 * table): what was fetched for the project, what could be read, and what was read from it.
 */
export function ProjectDocuments({ projectId }: { projectId: string }) {
  const t = useTranslations('consoleLayout.content.project');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const canOpen = useCanOpen();
  const [page, setPage] = useState(1);
  const params = { page };
  const query = useQuery({
    queryKey: [...queryKeys.explorer.project(projectId), 'documents', params],
    queryFn: ({ signal }) => api.console.explorer.projectDocuments(projectId, params, { signal }),
    placeholderData: keepPreviousData,
  });
  const documentHref = useCallback(
    (document: ConsoleDocument) => explorerDocumentHref(document.id, { projectId }),
    [projectId],
  );
  const columns = useDocumentColumns(format, content, { variant: 'full', documentHref });
  const data = query.data;
  const { pagination, summary } = useListPagination(
    data === undefined ? undefined : { ...data, count: data.items.length },
    setPage,
  );

  return (
    <SectionCard
      title={t('documentsTitle')}
      description={t('documentsDescription')}
      actions={
        canOpen('documents') ? (
          <Button asChild variant="outline" size="sm">
            <Link href={documentsHref({ projectId })}>{t('openDocuments')}</Link>
          </Button>
        ) : null
      }
      flush
    >
      {query.isError && data === undefined ? (
        <div className="p-4">
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <DataTable
          caption={t('documentsTitle')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.id}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={t('noDocuments')} className="border-0" />}
        />
      )}
    </SectionCard>
  );
}
