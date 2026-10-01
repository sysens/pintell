'use client';

import type { ConsoleOverview } from '@pintell/contracts';
import { Button, cn, DataTable } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowRightIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { SyncRunStatusBadge } from '@/components/data/status-badges';
import type { Formatters } from '@/lib/format/use-format';

type SourceHealth = ConsoleOverview['syncHealth'][number];

function useSyncHealthColumns(format: Formatters, now: number): ColumnDef<SourceHealth>[] {
  const t = useTranslations('consoleDashboard.syncHealth');
  const tEnums = useTranslations('enums');
  return useMemo(
    () => [
      {
        id: 'source',
        header: t('source'),
        cell: ({ row }) => (
          <span className="text-heading font-medium">
            {tEnums(`sourceShort.${row.original.source}`)}
          </span>
        ),
      },
      {
        id: 'lastRun',
        header: t('lastRun'),
        cell: ({ row }) => {
          const { lastRunStatus, lastRunAt } = row.original;
          if (lastRunStatus === null || lastRunAt === null) {
            return <span className="text-muted-foreground">{t('never')}</span>;
          }
          return (
            <span className="flex flex-wrap items-center gap-2">
              <SyncRunStatusBadge status={lastRunStatus} />
              <time
                dateTime={lastRunAt}
                title={format.dateTime(lastRunAt)}
                className="text-muted-foreground text-xs"
              >
                {format.relative(lastRunAt, now)}
              </time>
            </span>
          );
        },
      },
      {
        id: 'lastSuccess',
        header: t('lastSuccess'),
        cell: ({ row }) =>
          row.original.lastSuccessAt === null ? (
            <span className="text-muted-foreground">{t('never')}</span>
          ) : (
            <time
              dateTime={row.original.lastSuccessAt}
              title={format.dateTime(row.original.lastSuccessAt)}
              className="whitespace-nowrap"
            >
              {format.relative(row.original.lastSuccessAt, now)}
            </time>
          ),
      },
      {
        id: 'runs',
        header: t('runs'),
        meta: { align: 'end' },
        cell: ({ row }) => format.number(row.original.runsInWindow),
      },
      {
        id: 'failures',
        header: t('failures'),
        meta: { align: 'end' },
        cell: ({ row }) => (
          <span
            className={cn(
              row.original.failuresInWindow > 0 && 'text-destructive-foreground font-semibold',
            )}
          >
            {format.number(row.original.failuresInWindow)}
          </span>
        ),
      },
    ],
    [t, tEnums, format, now],
  );
}

/** Per-source sync outcome over the API's window, with the last run and last success. */
export function SyncHealthCard({
  health,
  format,
  now,
  canOpenRuns,
}: {
  health: ConsoleOverview['syncHealth'];
  format: Formatters;
  now: number;
  canOpenRuns: boolean;
}) {
  const t = useTranslations('consoleDashboard.syncHealth');
  const columns = useSyncHealthColumns(format, now);
  const hours = health[0]?.windowHours ?? 24;

  return (
    <SectionCard
      title={t('title')}
      description={t('description', { hours })}
      flush
      actions={
        canOpenRuns ? (
          <Button asChild variant="ghost" size="sm">
            <Link href="/ingestion">
              {t('allRuns')}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        ) : null
      }
    >
      <DataTable
        caption={t('title')}
        columns={columns}
        data={health}
        getRowId={(row) => row.source}
        emptyState={<p className="text-muted-foreground text-sm">{t('empty')}</p>}
      />
    </SectionCard>
  );
}
