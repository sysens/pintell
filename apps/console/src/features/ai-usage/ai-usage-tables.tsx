'use client';

import type { AiUsage, AiUsageCall, AiUsageTotals } from '@pintell/contracts';
import { DataTable, EmptyState, cn } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo } from 'react';

import { ErrorDetail } from '@/components/data/error-detail';
import { SectionCard } from '@/components/data/section-card';
import type { ContentFormatters } from '@/features/content-shared/format';
import type { Formatters } from '@/lib/format/use-format';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/** A call's or a slice's wall time: milliseconds under a second, seconds above. */
export function useDuration(format: Formatters): (ms: number | null) => string {
  const t = useTranslations('consolePipeline.aiUsage');
  const tValue = useTranslations('consoleLayout.value');
  return (ms) =>
    ms === null
      ? tValue('empty')
      : ms < 1000
        ? `${format.number(ms)} ms`
        : t('seconds', { value: format.number(Math.round(ms / 100) / 10) });
}

function useTotalsColumns<Row extends AiUsageTotals>(
  label: { id: string; header: string; cell: (row: Row) => ReactNode },
  format: Formatters,
  content: ContentFormatters,
): ColumnDef<Row>[] {
  const t = useTranslations('consolePipeline.aiUsage.breakdown');
  const duration = useDuration(format);
  return useMemo(
    (): ColumnDef<Row>[] => [
      { id: label.id, header: label.header, cell: ({ row }) => label.cell(row.original) },
      {
        id: 'requests',
        header: t('requests'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.requests),
      },
      {
        id: 'ok',
        header: t('ok'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.ok),
      },
      {
        id: 'failed',
        header: t('failed'),
        meta: NUMERIC,
        cell: ({ row }) => (
          <span className={cn(row.original.failed > 0 && 'text-destructive font-semibold')}>
            {format.number(row.original.failed)}
          </span>
        ),
      },
      {
        id: 'input',
        header: t('inputTokens'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.inputTokens),
      },
      {
        id: 'output',
        header: t('outputTokens'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.outputTokens),
      },
      {
        id: 'cost',
        header: t('cost'),
        meta: NUMERIC,
        cell: ({ row }) => content.usd(row.original.costUsd),
      },
      {
        id: 'average',
        header: t('averageTime'),
        meta: NUMERIC,
        cell: ({ row }) => duration(row.original.averageMs),
      },
    ],
    [label, t, format, content, duration],
  );
}

/** By feature, by model and by day: one table each, the same columns. */
export function BreakdownCards({
  usage,
  format,
  content,
}: {
  usage: AiUsage;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.aiUsage');
  const byFeature = useTotalsColumns<AiUsage['byFeature'][number]>(
    { id: 'feature', header: t('breakdown.feature'), cell: (row) => t(`features.${row.feature}`) },
    format,
    content,
  );
  const byModel = useTotalsColumns<AiUsage['byModel'][number]>(
    {
      id: 'model',
      header: t('breakdown.model'),
      cell: (row) => <span className="font-mono text-xs break-all">{row.model}</span>,
    },
    format,
    content,
  );
  const byDay = useTotalsColumns<AiUsage['byDay'][number]>(
    {
      id: 'day',
      header: t('breakdown.day'),
      cell: (row) => <span className="font-mono text-xs">{row.day}</span>,
    },
    format,
    content,
  );
  const empty = <EmptyState title={t('breakdown.empty')} className="border-0" />;
  const table = 'rounded-none border-0 shadow-none';
  return (
    <>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title={t('breakdown.byFeature')} flush>
          <DataTable
            caption={t('breakdown.byFeature')}
            columns={byFeature}
            data={usage.byFeature}
            getRowId={(row) => row.feature}
            className={table}
            emptyState={empty}
          />
        </SectionCard>
        <SectionCard title={t('breakdown.byModel')} flush>
          <DataTable
            caption={t('breakdown.byModel')}
            columns={byModel}
            data={usage.byModel}
            getRowId={(row) => row.model}
            className={table}
            emptyState={empty}
          />
        </SectionCard>
      </div>
      <SectionCard title={t('breakdown.byDay')} flush>
        <DataTable
          caption={t('breakdown.byDay')}
          columns={byDay}
          data={usage.byDay}
          getRowId={(row) => row.day}
          className={table}
          emptyState={empty}
        />
      </SectionCard>
    </>
  );
}

function useCallColumns(format: Formatters, content: ContentFormatters): ColumnDef<AiUsageCall>[] {
  const t = useTranslations('consolePipeline.aiUsage');
  const duration = useDuration(format);
  return useMemo(
    (): ColumnDef<AiUsageCall>[] => [
      {
        id: 'at',
        header: t('recent.at'),
        cell: ({ row }) => (
          <time dateTime={row.original.at} className="text-xs whitespace-nowrap">
            {format.dateTime(row.original.at)}
          </time>
        ),
      },
      {
        id: 'feature',
        header: t('recent.feature'),
        cell: ({ row }) => t(`features.${row.original.feature}`),
      },
      {
        id: 'model',
        header: t('recent.model'),
        cell: ({ row }) => (
          <span className="font-mono text-xs break-all">{row.original.model}</span>
        ),
      },
      {
        id: 'status',
        header: t('recent.status'),
        cell: ({ row }) =>
          row.original.status === 'ok' ? (
            <span className="text-xs">{t('recent.ok')}</span>
          ) : (
            <span className="text-destructive text-xs font-semibold">
              {t('recent.failed')}
              {row.original.failure === null ? null : ` · ${row.original.failure}`}
            </span>
          ),
      },
      {
        id: 'tokens',
        header: t('recent.tokens'),
        meta: NUMERIC,
        cell: ({ row }) =>
          `${format.number(row.original.inputTokens)} / ${format.number(row.original.outputTokens)}`,
      },
      {
        id: 'cost',
        header: t('recent.cost'),
        meta: NUMERIC,
        cell: ({ row }) => content.usd(row.original.costUsd),
      },
      {
        id: 'duration',
        header: t('recent.duration'),
        meta: NUMERIC,
        cell: ({ row }) => duration(row.original.durationMs),
      },
      {
        id: 'error',
        header: t('recent.error'),
        cell: ({ row }) => <ErrorDetail message={row.original.detail} />,
      },
    ],
    [t, format, content, duration],
  );
}

/** The failure reasons, then the latest calls with their outcome, tokens, cost and time. */
export function CallsCards({
  usage,
  format,
  content,
}: {
  usage: AiUsage;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.aiUsage');
  const columns = useCallColumns(format, content);
  return (
    <>
      <SectionCard title={t('failures.title')} description={t('failures.description')}>
        {usage.failures.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t('failures.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {usage.failures.map((failure) => (
              <li key={failure.reason} className="flex justify-between gap-4">
                <span className="font-mono text-xs">{failure.reason}</span>
                <span className="tabular-nums">{format.number(failure.count)}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <SectionCard title={t('recent.title')} description={t('recent.description')} flush>
        <DataTable
          caption={t('recent.title')}
          columns={columns}
          data={usage.recent}
          getRowId={(row) => row.id}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={t('recent.empty')} className="border-0" />}
        />
      </SectionCard>
    </>
  );
}
