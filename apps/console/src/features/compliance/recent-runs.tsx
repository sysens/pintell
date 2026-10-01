'use client';

import type { ExtractionRunRow } from '@pintell/contracts';
import { DataTable, EmptyState } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ErrorDetail } from '@/components/data/error-detail';
import { SectionCard } from '@/components/data/section-card';
import { NoticeLink } from '@/features/content-shared/content-links';
import type { ContentFormatters } from '@/features/content-shared/format';
import { ExtractionRunBadge } from '@/features/content-shared/status-badges';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

function useRunColumns(
  format: Formatters,
  content: ContentFormatters,
): ColumnDef<ExtractionRunRow>[] {
  const t = useTranslations('consolePipeline.compliance.runs');
  const tValue = useTranslations('consoleLayout.value');
  const countryLabel = useUpstreamLabel('country');
  return useMemo(
    (): ColumnDef<ExtractionRunRow>[] => [
      {
        id: 'notice',
        header: t('notice'),
        cell: ({ row }) => (
          <div className="flex max-w-96 min-w-60 flex-col gap-0.5">
            <NoticeLink
              noticeId={row.original.noticeId}
              label={row.original.title === '' ? row.original.noticeId : row.original.title}
              className="font-semibold"
            />
            <span className="text-muted-foreground text-xs">
              <span className="font-mono">{row.original.noticeId}</span>
              {row.original.countries.length === 0
                ? null
                : ` · ${row.original.countries.map((country) => countryLabel(country)).join(', ')}`}
            </span>
          </div>
        ),
      },
      {
        id: 'layers',
        header: t('layers'),
        cell: ({ row }) => (
          <span className="font-mono text-xs whitespace-nowrap">
            {row.original.layers.join(', ')}
          </span>
        ),
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => {
          const run = row.original;
          // Read and found nothing is the normal outcome for most notices, not a fault.
          const empty = run.status === 'ok' && run.requirements === 0 && run.expertPositions === 0;
          return (
            <div className="flex flex-col items-start gap-1">
              <ExtractionRunBadge status={run.status} />
              {empty ? <span className="text-muted-foreground text-xs">{t('nothing')}</span> : null}
            </div>
          );
        },
      },
      {
        id: 'model',
        header: t('model'),
        cell: ({ row }) =>
          row.original.model === null ? (
            <span className="text-muted-foreground text-xs">{t('rulesOnly')}</span>
          ) : (
            <span className="font-mono text-xs break-all">{row.original.model}</span>
          ),
      },
      {
        id: 'requirements',
        header: t('requirements'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.requirements),
      },
      {
        id: 'experts',
        header: t('experts'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.expertPositions),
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
          const { durationMs, status } = row.original;
          if (durationMs === null) {
            return (
              <span className="text-muted-foreground">
                {status === 'running' ? t('running') : tValue('empty')}
              </span>
            );
          }
          return durationMs < 1000
            ? t('milliseconds', { value: format.number(durationMs) })
            : format.duration(durationMs / 1000);
        },
      },
      {
        id: 'error',
        header: t('error'),
        cell: ({ row }) => <ErrorDetail message={row.original.error} />,
      },
      {
        id: 'created',
        header: t('created'),
        cell: ({ row }) => (
          <time dateTime={row.original.createdAt} className="text-xs whitespace-nowrap">
            {format.dateTime(row.original.createdAt)}
          </time>
        ),
      },
    ],
    [t, tValue, countryLabel, format, content],
  );
}

/** The latest extraction runs, newest first; requirements and expert positions side by side. */
export function RecentRunsCard({
  runs,
  format,
  content,
}: {
  runs: ExtractionRunRow[];
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.compliance.runs');
  const columns = useRunColumns(format, content);
  return (
    <SectionCard title={t('title')} description={t('description')} flush>
      <DataTable
        caption={t('title')}
        columns={columns}
        data={runs}
        getRowId={(row) => row.id}
        className="rounded-none border-0 shadow-none"
        emptyState={<EmptyState title={t('empty')} className="border-0" />}
      />
    </SectionCard>
  );
}
