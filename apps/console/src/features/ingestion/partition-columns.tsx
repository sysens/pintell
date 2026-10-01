'use client';

import type { Partition } from '@pintell/contracts';
import { Progress } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { PlayIcon, RotateCcwIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ErrorDetail } from '@/components/data/error-detail';
import { PartitionStatusBadge } from '@/components/data/status-badges';
import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import type { Formatters } from '@/lib/format/use-format';

import type { PartitionActions } from './use-partition-actions';

/** Columns of the backfill partition table, with per-row run and reset (L-02, L-45). */
export function usePartitionColumns(
  format: Formatters,
  actions: Pick<PartitionActions, 'reset' | 'run'>,
): ColumnDef<Partition>[] {
  const t = useTranslations('consoleIngestion.backfill');
  const tKind = useTranslations('enums.partitionKind');
  const tValue = useTranslations('consoleLayout.value');

  return useMemo(
    (): ColumnDef<Partition>[] => [
      {
        id: 'partition',
        header: t('partition'),
        cell: ({ row }) => (
          <div className="flex max-w-72 min-w-48 flex-col">
            <span className="font-semibold">{row.original.label}</span>
            <span className="text-muted-foreground font-mono text-xs break-all">
              {row.original.key}
            </span>
          </div>
        ),
      },
      {
        id: 'kind',
        header: t('kind'),
        cell: ({ row }) => tKind(row.original.kind),
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => <PartitionStatusBadge status={row.original.status} />,
      },
      {
        id: 'progress',
        header: t('progress'),
        cell: ({ row }) => {
          const partition = row.original;
          const total = partition.reachableTotal ?? partition.upstreamTotal;
          return (
            <div className="flex min-w-44 flex-col gap-1">
              <div className="flex items-center gap-2">
                <Progress
                  value={partition.progressPercent}
                  aria-label={t('progressLabel', { label: partition.label })}
                  className="flex-1"
                />
                <span className="w-12 text-right text-xs font-semibold tabular-nums">
                  {tValue('percent', {
                    value: format.number(Math.round(partition.progressPercent)),
                  })}
                </span>
              </div>
              <span className="text-muted-foreground text-xs tabular-nums">
                {total === null
                  ? t('offsetUnknown', { offset: format.number(partition.nextOffset) })
                  : t('offset', {
                      offset: format.number(partition.nextOffset),
                      total: format.number(total),
                    })}
              </span>
            </div>
          );
        },
      },
      {
        id: 'pages',
        header: t('pages'),
        cell: ({ row }) => (
          <div className="flex flex-col text-xs whitespace-nowrap tabular-nums">
            <span>{t('pagesValue', { done: format.number(row.original.pagesDone) })}</span>
            {row.original.pagesFailed > 0 ? (
              <span className="text-destructive font-semibold">
                {t('pagesFailed', { count: format.number(row.original.pagesFailed) })}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'rows',
        header: t('rows'),
        cell: ({ row }) => (
          <span className="text-xs tabular-nums">
            {t('rowsValue', {
              created: format.number(row.original.created),
              updated: format.number(row.original.updated),
              unchanged: format.number(row.original.unchanged),
            })}
          </span>
        ),
      },
      {
        id: 'updatedAt',
        header: t('updatedAt'),
        cell: ({ row }) => (
          <time dateTime={row.original.updatedAt} className="text-xs whitespace-nowrap">
            {format.dateTime(row.original.updatedAt)}
          </time>
        ),
      },
      {
        id: 'lastError',
        header: t('lastError'),
        cell: ({ row }) => <ErrorDetail message={row.original.lastError} />,
      },
      {
        id: 'actions',
        header: t('actions'),
        cell: ({ row }) => {
          const partition = row.original;
          const running = partition.status === 'running';
          return (
            <div className="flex gap-1.5">
              <ConfirmActionButton
                mutation={actions.run}
                variables={partition}
                disabled={running || partition.status === 'completed'}
                icon={<PlayIcon aria-hidden="true" />}
                label={t('run')}
                title={t('runTitle', { label: partition.label })}
                description={t('runBody')}
              />
              <ConfirmActionButton
                mutation={actions.reset}
                variables={partition}
                disabled={running}
                destructive
                variant="ghost"
                icon={<RotateCcwIcon aria-hidden="true" />}
                label={t('reset')}
                title={t('resetTitle', { label: partition.label })}
                description={t('resetBody')}
              />
            </div>
          );
        },
      },
    ],
    [t, tKind, tValue, format, actions.run, actions.reset],
  );
}
