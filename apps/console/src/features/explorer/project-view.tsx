'use client';

import type { ExplorerProjectDetail } from '@pintell/contracts';
import { Button, DataTable, EmptyState, KeyValueList, PageHeader } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { useCanOpen } from '@/features/content-shared/content-links';
import { DetailPending } from '@/features/content-shared/detail-state';
import { useContentFormat } from '@/features/content-shared/format';
import { explorerNoticeHref, noticesHref } from '@/features/content-shared/links';
import { StageBadge } from '@/features/content-shared/status-badges';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat, type Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

import { ExplorerBreadcrumb } from './explorer-breadcrumb';
import { ProjectDocuments } from './project-documents';
import { ProjectProfileCard } from './project-profile';
import { TeamLeadsCard } from './team-leads';

type ProjectNotice = ExplorerProjectDetail['notices'][number];

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

function useProjectNoticeColumns(
  projectId: string,
  format: Formatters,
): ColumnDef<ProjectNotice>[] {
  const t = useTranslations('consolePipeline.explorer.project');
  const tValue = useTranslations('consoleLayout.value');
  const typeLabel = useUpstreamLabel('noticeType');
  return useMemo(
    (): ColumnDef<ProjectNotice>[] => [
      {
        id: 'notice',
        header: t('notice'),
        cell: ({ row }) => (
          <div className="flex max-w-lg min-w-64 flex-col gap-0.5">
            <Link
              href={explorerNoticeHref(row.original.noticeId, projectId)}
              className="text-foreground font-semibold underline-offset-4 hover:underline"
            >
              {row.original.title === '' ? row.original.noticeId : row.original.title}
            </Link>
            <span className="text-muted-foreground font-mono text-xs">{row.original.noticeId}</span>
          </div>
        ),
      },
      {
        id: 'type',
        header: t('type'),
        cell: ({ row }) => <span className="text-xs">{typeLabel(row.original.noticeType)}</span>,
      },
      {
        id: 'stage',
        header: t('stage'),
        cell: ({ row }) => <StageBadge stage={row.original.stage} />,
      },
      {
        id: 'published',
        header: t('published'),
        cell: ({ row }) =>
          row.original.publishedOn === null
            ? tValue('empty')
            : format.calendarDate(row.original.publishedOn),
      },
      {
        id: 'deadline',
        header: t('deadline'),
        cell: ({ row }) =>
          row.original.deadlineDate === null
            ? tValue('empty')
            : format.calendarDate(row.original.deadlineDate),
      },
      {
        id: 'requirements',
        header: t('requirements'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.requirements),
      },
      {
        id: 'documents',
        header: t('documents'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.documents),
      },
    ],
    [t, tValue, typeLabel, projectId, format],
  );
}

/**
 * One project (explorer level 2): its facts, the mirrored project row and its team leads,
 * and every notice that names it.
 */
export function ProjectView({ id }: { id: string }) {
  const t = useTranslations('consolePipeline.explorer.project');
  const tValue = useTranslations('consoleLayout.value');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const canOpen = useCanOpen();
  const countryLabel = useUpstreamLabel('country');
  const columns = useProjectNoticeColumns(id, format);
  const query = useQuery({
    queryKey: queryKeys.explorer.project(id),
    queryFn: ({ signal }) => api.console.explorer.project(id, { signal }),
  });
  const breadcrumb = <ExplorerBreadcrumb location={{ level: 'project', projectId: id }} />;

  if (query.data === undefined) {
    return (
      <DetailPending
        error={query.isError ? query.error : null}
        onRetry={() => void query.refetch()}
        header={breadcrumb}
      />
    );
  }

  const project = query.data;
  const sum = (pick: (notice: ProjectNotice) => number) =>
    project.notices.reduce((total, notice) => total + pick(notice), 0);
  const open = project.notices.filter((notice) => notice.stage === 'open').length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumb={breadcrumb}
        title={project.name ?? project.projectId}
        meta={
          <>
            <span className="font-mono">{project.projectId}</span>
            {project.country === null ? null : <span>{countryLabel(project.country)}</span>}
          </>
        }
        actions={
          canOpen('notices') ? (
            <Button asChild variant="outline" size="sm">
              <Link href={noticesHref({ projectId: project.projectId })}>{t('openNotices')}</Link>
            </Button>
          ) : null
        }
      />
      {query.isError ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      <SectionCard title={t('facts')}>
        <KeyValueList
          items={[
            { id: 'id', label: t('id'), value: project.projectId },
            { id: 'name', label: t('name'), value: project.name ?? tValue('empty') },
            {
              id: 'country',
              label: t('country'),
              value: project.country === null ? tValue('empty') : countryLabel(project.country),
            },
            {
              id: 'notices',
              label: t('noticeCount'),
              value: t('noticeCountValue', {
                total: format.number(project.notices.length),
                open: format.number(open),
              }),
            },
            {
              id: 'requirements',
              label: t('requirements'),
              value: format.number(sum((notice) => notice.requirements)),
            },
            {
              // Summed per notice: a document linked by two notices counts twice here.
              id: 'documents',
              label: t('documentLinks'),
              value: format.number(sum((notice) => notice.documents)),
            },
          ]}
        />
      </SectionCard>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="min-w-0">
          <ProjectProfileCard profile={project.profile} format={format} content={content} />
        </div>
        <div className="min-w-0">
          <TeamLeadsCard leads={project.teamLeads} format={format} />
        </div>
      </div>
      <SectionCard title={t('noticesTitle')} description={t('noticesDescription')} flush>
        <DataTable
          caption={t('noticesTitle')}
          columns={columns}
          data={project.notices}
          getRowId={(row) => row.noticeId}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={t('noNotices')} className="border-0" />}
        />
      </SectionCard>
      <ProjectDocuments projectId={project.projectId} />
    </div>
  );
}
