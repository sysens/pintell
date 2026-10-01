'use client';

import { Button, DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { ExternalLink, useCanOpen } from '@/features/content-shared/content-links';
import { DetailPending } from '@/features/content-shared/detail-state';
import { hasStoredFile } from '@/features/content-shared/document-cells';
import { documentName, useContentFormat } from '@/features/content-shared/format';
import { reviewHref } from '@/features/content-shared/links';
import { OpenDocumentButton } from '@/features/content-shared/open-document';
import { DocumentStageBadge, DocumentStatusBadge } from '@/features/content-shared/status-badges';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';

import { pickContext } from './breadcrumbs';
import { DocumentFactsCard, LinkedNoticesCard } from './document-facts';
import { ExplorerBreadcrumb } from './explorer-breadcrumb';
import { useRequirementColumns } from './requirement-columns';

/**
 * One document (explorer level 4): what is stored about it, every notice linking it, and
 * the requirements read out of it with their evidence.
 */
export function ExplorerDocumentView({
  id,
  noticeParam,
  projectParam,
}: {
  id: string;
  /** `?notice=` and `?project=`: the way down, confirmed against the document's links. */
  noticeParam: string | undefined;
  projectParam: string | undefined;
}) {
  const t = useTranslations('consolePipeline.explorer.document');
  const tRequirements = useTranslations('consolePipeline.explorer.requirements');
  const tEnums = useTranslations('enums');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const canOpen = useCanOpen();
  const columns = useRequirementColumns(format);
  const query = useQuery({
    queryKey: queryKeys.explorer.document(id),
    queryFn: ({ signal }) => api.console.explorer.document(id, { signal }),
  });
  const document = query.data?.document;
  const noticeId =
    document === undefined ? noticeParam : pickContext(noticeParam, document.noticeIds);
  const projectId =
    document === undefined ? projectParam : pickContext(projectParam, document.projectIds);
  const breadcrumb = (
    <ExplorerBreadcrumb
      location={{ level: 'document', documentId: id, noticeId, projectId }}
      documentName={document === undefined ? undefined : documentName(document)}
    />
  );

  if (query.data === undefined || document === undefined) {
    return (
      <DetailPending
        error={query.isError ? query.error : null}
        onRetry={() => void query.refetch()}
        header={breadcrumb}
      />
    );
  }

  const { requirements } = query.data;
  const name = documentName(document);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumb={breadcrumb}
        title={<span className="break-all">{name}</span>}
        meta={
          <>
            <span>{tEnums(`documentKind.${document.kind}`)}</span>
            <DocumentStatusBadge status={document.status} />
            <DocumentStageBadge stage={document.stage} />
          </>
        }
        actions={
          <>
            {hasStoredFile(document) ? (
              <OpenDocumentButton documentId={document.id} name={name} />
            ) : null}
            {canOpen('review') ? (
              <Button asChild variant="outline" size="sm">
                <Link href={reviewHref({ documentId: document.id })}>{t('openAudit')}</Link>
              </Button>
            ) : null}
            {document.url === null ? null : (
              <ExternalLink href={document.url} className="text-sm">
                {t('openUpstream')}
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
          <DocumentFactsCard document={document} format={format} content={content} />
        </div>
        <div className="min-w-0">
          <LinkedNoticesCard document={document} />
        </div>
      </div>
      <SectionCard
        title={tRequirements('title', { count: requirements.length })}
        description={tRequirements('description')}
        flush
      >
        <DataTable
          caption={tRequirements('caption')}
          columns={columns}
          data={requirements}
          getRowId={(row) => row.id}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={tRequirements('empty')} className="border-0" />}
        />
      </SectionCard>
    </div>
  );
}
