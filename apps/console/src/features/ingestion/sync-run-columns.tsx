'use client';

import { SYNC_RUN_TRIGGERS, type SyncRun } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ErrorDetail } from '@/components/data/error-detail';
import { SyncRunStatusBadge } from '@/components/data/status-badges';
import type { Formatters } from '@/lib/format/use-format';

import { RunNotes } from './run-notes';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/** Columns of the sync-run audit trail (L-08, L-45). */
export function useSyncRunColumns(format: Formatters): ColumnDef<SyncRun>[] {
  const t = useTranslations('consoleIngestion.syncRuns');
  const tSource = useTranslations('enums.sourceShort');
  return useMemo(
    () => [
      {
        id: 'started',
        header: t('started'),
        cell: ({ row }) => (
          <time dateTime={row.original.startedAt} className="whitespace-nowrap">
            {format.dateTime(row.original.startedAt)}
          </time>
        ),
      },
      {
        id: 'source',
        header: t('source'),
        cell: ({ row }) => <span className="font-semibold">{tSource(row.original.source)}</span>,
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => <SyncRunStatusBadge status={row.original.status} />,
      },
      {
        id: 'finished',
        header: t('finished'),
        cell: ({ row }) =>
          row.original.finishedAt === null ? (
            <span className="text-muted-foreground">{t('running')}</span>
          ) : (
            <time dateTime={row.original.finishedAt} className="whitespace-nowrap">
              {format.dateTime(row.original.finishedAt)}
            </time>
          ),
      },
      {
        id: 'trigger',
        header: t('trigger'),
        cell: ({ row }) => {
          const trigger = SYNC_RUN_TRIGGERS.find((value) => value === row.original.trigger);
          // Older rows may carry free text; it is shown as recorded.
          return trigger === undefined ? (
            <span className="font-mono text-xs break-all">{row.original.trigger}</span>
          ) : (
            t(`triggers.${trigger}`)
          );
        },
      },
      {
        id: 'duration',
        header: t('duration'),
        meta: NUMERIC,
        cell: ({ row }) =>
          row.original.durationSeconds === null ? (
            <span className="text-muted-foreground">{t('running')}</span>
          ) : (
            format.duration(row.original.durationSeconds)
          ),
      },
      {
        id: 'pages',
        header: t('pages'),
        meta: NUMERIC,
        cell: ({ row }) => (
          <div className="flex flex-col items-end">
            <span className="whitespace-nowrap">
              {t('pagesValue', {
                fetched: format.number(row.original.pagesFetched),
                requested: format.number(row.original.pagesRequested),
              })}
            </span>
            {row.original.pagesFailed > 0 ? (
              <span className="text-destructive text-xs font-semibold">
                {t('pagesFailed', { count: format.number(row.original.pagesFailed) })}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'seen',
        header: t('seen'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.noticesSeen),
      },
      {
        id: 'created',
        header: t('created'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.created),
      },
      {
        id: 'updated',
        header: t('updated'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.updated),
      },
      {
        id: 'unchanged',
        header: t('unchanged'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.unchanged),
      },
      {
        id: 'skipped',
        header: t('skipped'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.skipped),
      },
      {
        id: 'upstreamTotal',
        header: t('upstreamTotal'),
        meta: NUMERIC,
        cell: ({ row }) =>
          row.original.upstreamTotal === null ? (
            <span className="text-muted-foreground">{t('unknown')}</span>
          ) : (
            format.number(row.original.upstreamTotal)
          ),
      },
      {
        id: 'error',
        header: t('error'),
        cell: ({ row }) => {
          const { errorMessage, notes } = row.original;
          if (errorMessage === null && notes.length > 0) {
            return <RunNotes notes={notes} />;
          }
          return (
            <div className="flex flex-col gap-1">
              <ErrorDetail message={errorMessage} />
              <RunNotes notes={notes} />
            </div>
          );
        },
      },
    ],
    [t, tSource, format],
  );
}
