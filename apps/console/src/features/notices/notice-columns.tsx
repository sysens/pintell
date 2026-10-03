'use client';

import type { ConsoleNotice } from '@pintell/contracts';
import { Badge } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { noticeInspectorHref } from '@/features/content-shared/links';
import { StageBadge } from '@/features/content-shared/status-badges';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/**
 * Columns of the notice list; the title links to the notice inspector. A funder Pintell does
 * not sync shows under its own name, and a notice an operator entered is marked as such.
 */
export function useNoticeColumns(format: Formatters): ColumnDef<ConsoleNotice>[] {
  const t = useTranslations('consolePipeline.notices.list');
  const tEnums = useTranslations('enums');
  const tValue = useTranslations('consoleLayout.value');
  const countryLabel = useUpstreamLabel('country');
  const typeLabel = useUpstreamLabel('noticeType');

  return useMemo(
    (): ColumnDef<ConsoleNotice>[] => [
      {
        id: 'notice',
        header: t('notice'),
        // Two lines of title at a fixed width keep every row the same short height; the
        // whole title is the link's tooltip and the inspector's heading.
        cell: ({ row }) => {
          const title = row.original.title === '' ? row.original.id : row.original.title;
          return (
            <div className="flex w-96 flex-col gap-0.5">
              <Link
                href={noticeInspectorHref(row.original.id)}
                title={title}
                className="text-foreground line-clamp-2 font-semibold underline-offset-4 hover:underline"
              >
                {title}
              </Link>
              <span className="text-muted-foreground truncate font-mono text-xs">
                {row.original.referenceNo === null
                  ? row.original.id
                  : `${row.original.id} · ${row.original.referenceNo}`}
              </span>
            </div>
          );
        },
      },
      {
        id: 'source',
        header: t('source'),
        cell: ({ row }) => (
          <span className="block max-w-40 text-xs">
            {row.original.source === 'other' && row.original.funderName !== null
              ? row.original.funderName
              : tEnums(`sourceShort.${row.original.source}`)}
          </span>
        ),
      },
      {
        id: 'provenance',
        header: t('provenance'),
        cell: ({ row }) =>
          row.original.provenance === 'manual' ? (
            <Badge variant="outline">{t('provenanceManual')}</Badge>
          ) : (
            <span className="text-muted-foreground text-xs">{t('provenanceFeed')}</span>
          ),
      },
      {
        id: 'type',
        header: t('type'),
        cell: ({ row }) => (
          <div className="flex w-40 flex-col text-xs">
            <span className="line-clamp-2">{typeLabel(row.original.noticeType)}</span>
            {row.original.noticeStatus === null ? null : (
              <span className="text-muted-foreground">{row.original.noticeStatus}</span>
            )}
          </div>
        ),
      },
      {
        id: 'stage',
        header: t('stage'),
        cell: ({ row }) => <StageBadge stage={row.original.stage} />,
      },
      {
        id: 'countries',
        header: t('countries'),
        cell: ({ row }) => (
          <span className="line-clamp-2 max-w-44 text-xs">
            {row.original.countries.length === 0
              ? tValue('empty')
              : row.original.countries.map((country) => countryLabel(country)).join(', ')}
          </span>
        ),
      },
      {
        id: 'published',
        header: t('published'),
        cell: ({ row }) =>
          row.original.publishedOn === null ? (
            tValue('empty')
          ) : (
            <time dateTime={row.original.publishedOn} className="text-xs whitespace-nowrap">
              {format.calendarDate(row.original.publishedOn)}
            </time>
          ),
      },
      {
        id: 'deadline',
        header: t('deadline'),
        cell: ({ row }) =>
          row.original.deadlineDate === null ? (
            tValue('empty')
          ) : (
            <time dateTime={row.original.deadlineDate} className="text-xs whitespace-nowrap">
              {format.calendarDate(row.original.deadlineDate)}
            </time>
          ),
      },
      {
        id: 'category',
        header: t('category'),
        cell: ({ row }) => (
          <span className="text-xs">{tEnums(`categoryShort.${row.original.category}`)}</span>
        ),
      },
      {
        id: 'body',
        header: t('body'),
        meta: NUMERIC,
        cell: ({ row }) => (
          <span className="text-xs whitespace-nowrap">
            {t('bodyValue', {
              raw: format.number(row.original.rawChars),
              sanitized: format.number(row.original.sanitizedChars),
            })}
          </span>
        ),
      },
      {
        id: 'synced',
        header: t('synced'),
        cell: ({ row }) => (
          <time dateTime={row.original.lastSyncedAt} className="text-xs whitespace-nowrap">
            {format.dateTime(row.original.lastSyncedAt)}
          </time>
        ),
      },
    ],
    [t, tEnums, tValue, countryLabel, typeLabel, format],
  );
}
