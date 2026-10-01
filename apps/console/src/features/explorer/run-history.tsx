'use client';

import type { ConsoleExtractionRun } from '@pintell/contracts';
import { DataTable, EmptyState } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ErrorDetail } from '@/components/data/error-detail';
import { SectionCard } from '@/components/data/section-card';
import { QueryError } from '@/components/feedback/query-error';
import { ModuleLink } from '@/features/content-shared/content-links';
import { type ContentFormatters, useContentFormat } from '@/features/content-shared/format';
import { explorerDocumentHref, organizationHref } from '@/features/content-shared/links';
import { ExtractionRunBadge } from '@/features/content-shared/status-badges';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { type Formatters, useFormat } from '@/lib/format/use-format';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };
const NO_RUNS: ConsoleExtractionRun[] = [];

function useRunColumns(
  context: { noticeId: string; projectId: string | undefined },
  format: Formatters,
  content: ContentFormatters,
): ColumnDef<ConsoleExtractionRun>[] {
  const t = useTranslations('consoleLayout.content.runs');
  const tValue = useTranslations('consoleLayout.value');
  const tLayer = useTranslations('enums.extractionLayer');
  const { noticeId, projectId } = context;
  return useMemo(
    (): ColumnDef<ConsoleExtractionRun>[] => [
      {
        id: 'started',
        header: t('started'),
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5 text-xs whitespace-nowrap">
            <time dateTime={row.original.startedAt}>{format.dateTime(row.original.startedAt)}</time>
            <span className="text-muted-foreground">
              {row.original.finishedAt === null
                ? t('notFinished')
                : t('finished', { time: format.dateTime(row.original.finishedAt) })}
            </span>
          </div>
        ),
      },
      {
        id: 'layers',
        header: t('layers'),
        cell: ({ row }) => (
          <span
            className="font-mono text-xs whitespace-nowrap"
            title={row.original.layers.map((layer) => tLayer(layer)).join(', ')}
          >
            {row.original.layers.join(', ')}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => <ExtractionRunBadge status={row.original.status} />,
      },
      {
        id: 'model',
        header: t('model'),
        cell: ({ row }) => (
          <div className="flex min-w-32 flex-col gap-0.5 text-xs">
            {row.original.model === null ? (
              <span className="text-muted-foreground">{t('rulesOnly')}</span>
            ) : (
              <span className="font-mono break-all">{row.original.model}</span>
            )}
            {row.original.promptVersion === null ? null : (
              <span className="text-muted-foreground">
                {t('prompt', { version: row.original.promptVersion })}
              </span>
            )}
          </div>
        ),
      },
      {
        id: 'tokens',
        header: t('tokens'),
        cell: ({ row }) => {
          const run = row.original;
          const cached = run.cacheReadTokens + run.cacheWriteTokens > 0;
          return (
            <div className="flex flex-col gap-0.5 text-xs whitespace-nowrap tabular-nums">
              <span>
                {t('tokensValue', {
                  input: format.number(run.inputTokens),
                  output: format.number(run.outputTokens),
                })}
              </span>
              {cached ? (
                <span className="text-muted-foreground">
                  {t('cacheValue', {
                    read: format.number(run.cacheReadTokens),
                    write: format.number(run.cacheWriteTokens),
                  })}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'cost',
        header: t('cost'),
        meta: NUMERIC,
        cell: ({ row }) => content.usd(row.original.costUsd),
      },
      {
        id: 'duration',
        header: t('duration'),
        meta: NUMERIC,
        cell: ({ row }) => {
          const { durationMs } = row.original;
          if (durationMs === null) {
            return <span className="text-muted-foreground">{tValue('empty')}</span>;
          }
          return durationMs < 1000
            ? t('milliseconds', { value: format.number(durationMs) })
            : format.duration(durationMs / 1000);
        },
      },
      {
        id: 'produced',
        header: t('produced'),
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5 text-xs whitespace-nowrap">
            <span>{t('requirements', { count: row.original.requirements })}</span>
            <span>{t('positions', { count: row.original.expertPositions })}</span>
          </div>
        ),
      },
      {
        id: 'read',
        header: t('read'),
        cell: ({ row }) => {
          const { documentId, ownerOrganizationId } = row.original;
          return (
            <div className="flex flex-col gap-0.5 text-xs">
              {documentId === null ? (
                <span>{t('noticeText')}</span>
              ) : (
                <ModuleLink
                  module="explorer"
                  href={explorerDocumentHref(documentId, { noticeId, projectId })}
                >
                  {t('document')}
                </ModuleLink>
              )}
              {ownerOrganizationId === null ? null : (
                <ModuleLink module="organizations" href={organizationHref(ownerOrganizationId)}>
                  {t('privateUpload')}
                </ModuleLink>
              )}
            </div>
          );
        },
      },
      {
        id: 'error',
        header: t('error'),
        cell: ({ row }) => <ErrorDetail message={row.original.error} />,
      },
    ],
    [t, tValue, tLayer, noticeId, projectId, format, content],
  );
}

/**
 * Every extraction run over one notice (legacy admin ExtractionRun): layers, model and
 * prompt, tokens, cost and errors. Shown only to operators with the compliance module.
 */
export function RunHistoryCard({
  noticeId,
  projectId,
}: {
  noticeId: string;
  projectId: string | undefined;
}) {
  const t = useTranslations('consoleLayout.content.runs');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const columns = useRunColumns({ noticeId, projectId }, format, content);
  const query = useQuery({
    queryKey: queryKeys.explorer.noticeRuns(noticeId),
    queryFn: ({ signal }) => api.console.explorer.noticeRuns(noticeId, { signal }),
  });
  const runs = query.data?.items ?? NO_RUNS;
  const description =
    query.data?.truncated === true
      ? `${t('description')} ${t('truncated', { count: runs.length })}`
      : t('description');

  return (
    <SectionCard title={t('title')} description={description} flush>
      {query.isError && query.data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={runs}
          getRowId={(row) => row.id}
          loading={query.isPending}
          loadingLabel={tList('loading')}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={t('empty')} className="border-0" />}
        />
      )}
    </SectionCard>
  );
}
