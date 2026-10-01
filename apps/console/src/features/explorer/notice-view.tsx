'use client';

import type { ConsoleDocument } from '@pintell/contracts';
import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { ExternalLink, useCanOpen } from '@/features/content-shared/content-links';
import { DetailPending } from '@/features/content-shared/detail-state';
import { useDocumentColumns } from '@/features/content-shared/document-columns';
import { useContentFormat } from '@/features/content-shared/format';
import { explorerDocumentHref, noticeInspectorHref } from '@/features/content-shared/links';
import { StageBadge } from '@/features/content-shared/status-badges';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

import { AwardCard } from './award-card';
import { pickContext } from './breadcrumbs';
import { ExpertPositionsCard } from './expert-positions';
import { ExplorerBreadcrumb } from './explorer-breadcrumb';
import { ExplorerNoticeFacts, ExtractionCard } from './notice-cards';
import { RunHistoryCard } from './run-history';

/**
 * One notice (explorer level 3): its facts, whether requirements were read from it, the
 * documents it links (each leading to what was read out of it), the expert positions and
 * award stored for it and, with the compliance module, every extraction run over it.
 */
export function ExplorerNoticeView({
  id,
  projectParam,
}: {
  id: string;
  /** `?project=`: the project the operator came through, confirmed against the notice. */
  projectParam: string | undefined;
}) {
  const t = useTranslations('consolePipeline.explorer.notice');
  const tEnums = useTranslations('enums');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const canOpen = useCanOpen();
  const query = useQuery({
    queryKey: queryKeys.explorer.notice(id),
    queryFn: ({ signal }) => api.console.explorer.notice(id, { signal }),
  });
  const noticeProject = query.data?.notice.projectId;
  // Until the notice arrives the URL's project stands in; afterwards the notice decides.
  const projectId =
    noticeProject === undefined
      ? projectParam
      : pickContext(projectParam, noticeProject === null ? [] : [noticeProject]);
  const documentHref = useCallback(
    (document: ConsoleDocument) => explorerDocumentHref(document.id, { noticeId: id, projectId }),
    [id, projectId],
  );
  const columns = useDocumentColumns(format, content, { variant: 'compact', documentHref });
  const breadcrumb = <ExplorerBreadcrumb location={{ level: 'notice', noticeId: id, projectId }} />;

  if (query.data === undefined) {
    return (
      <DetailPending
        error={query.isError ? query.error : null}
        onRetry={() => void query.refetch()}
        header={breadcrumb}
      />
    );
  }

  const detail = query.data;
  const { notice } = detail;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumb={breadcrumb}
        title={notice.title === '' ? notice.id : notice.title}
        meta={
          <>
            <span className="font-mono">{notice.id}</span>
            <span>{tEnums(`sourceShort.${notice.source}`)}</span>
            <StageBadge stage={notice.stage} />
            <span>{tEnums(`categoryShort.${notice.category}`)}</span>
          </>
        }
        actions={
          <>
            {canOpen('notices') ? (
              <Button asChild variant="outline" size="sm">
                <Link href={noticeInspectorHref(notice.id)}>{t('openInspector')}</Link>
              </Button>
            ) : null}
            {notice.sourceUrl === null ? null : (
              <ExternalLink href={notice.sourceUrl} className="text-sm">
                {t('openSource')}
              </ExternalLink>
            )}
          </>
        }
      />
      {query.isError ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ExplorerNoticeFacts notice={notice} format={format} />
        </div>
        <div className="min-w-0">
          <ExtractionCard detail={detail} format={format} />
        </div>
      </div>
      <SectionCard
        title={t('documentsTitle', { count: detail.documents.length })}
        description={t('documentsDescription')}
        flush
      >
        <DataTable
          caption={t('documentsCaption')}
          columns={columns}
          data={detail.documents}
          getRowId={(row) => row.id}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={t('noDocuments')} className="border-0" />}
        />
      </SectionCard>
      <ExpertPositionsCard
        positions={detail.expertPositions}
        noticeId={notice.id}
        projectId={projectId}
        format={format}
      />
      {detail.award === null ? null : <AwardCard award={detail.award} format={format} />}
      {canOpen('compliance') ? <RunHistoryCard noticeId={notice.id} projectId={projectId} /> : null}
    </div>
  );
}
