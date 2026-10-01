'use client';

import { OTHER_KEY_PREFIX, type RequirementKeyDefinition } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ToneBadge } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';

import { KeyActions } from './key-actions';
import { LABEL_FIELDS } from './key-form';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/** Columns of the vocabulary; usage links to the audit filtered by the key. */
export function useKeyColumns(format: Formatters): ColumnDef<RequirementKeyDefinition>[] {
  const t = useTranslations('consoleReview.keys');
  const tGroup = useTranslations('enums.requirementGroup');
  const tValue = useTranslations('consoleLayout.value');

  return useMemo(
    () => [
      {
        id: 'key',
        header: t('column.key'),
        cell: ({ row }) => (
          <div className="flex max-w-64 min-w-40 flex-col items-start gap-1">
            <span className="font-mono text-xs font-semibold break-all">{row.original.key}</span>
            {row.original.isCanonical ? (
              <ToneBadge tone="info">{t('canonical')}</ToneBadge>
            ) : row.original.key.startsWith(OTHER_KEY_PREFIX) ? (
              <ToneBadge tone="warning">{t('awaitingPromotion')}</ToneBadge>
            ) : null}
          </div>
        ),
      },
      {
        id: 'labels',
        header: t('column.labels'),
        cell: ({ row }) => (
          <dl className="grid max-w-80 min-w-56 grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-sm">
            {LABEL_FIELDS.map((locale) => (
              <div key={locale} className="contents">
                <dt className="text-muted-foreground font-mono text-xs leading-5">
                  {t(`language.${locale}`)}
                </dt>
                <dd lang={locale} className="break-words">
                  {row.original.labels[locale].trim() === ''
                    ? tValue('empty')
                    : row.original.labels[locale]}
                </dd>
              </div>
            ))}
          </dl>
        ),
      },
      {
        id: 'group',
        header: t('column.group'),
        cell: ({ row }) => <span className="whitespace-nowrap">{tGroup(row.original.group)}</span>,
      },
      {
        id: 'description',
        header: t('column.description'),
        cell: ({ row }) =>
          row.original.description === null ? (
            <span className="text-muted-foreground">{tValue('empty')}</span>
          ) : (
            <p className="line-clamp-3 max-w-72 min-w-44 text-xs" title={row.original.description}>
              {row.original.description}
            </p>
          ),
      },
      {
        id: 'status',
        header: t('column.status'),
        cell: ({ row }) =>
          row.original.active ? (
            <ToneBadge tone="success">{t('active')}</ToneBadge>
          ) : (
            <ToneBadge tone="neutral">{t('inactive')}</ToneBadge>
          ),
      },
      {
        id: 'usage',
        header: t('column.usage'),
        meta: NUMERIC,
        cell: ({ row }) =>
          row.original.usage === 0 ? (
            format.number(0)
          ) : (
            <Link
              href={`/review?key=${encodeURIComponent(row.original.key)}`}
              className="text-foreground underline-offset-4 hover:underline"
            >
              {format.number(row.original.usage)}
            </Link>
          ),
      },
      {
        id: 'updated',
        header: t('column.updated'),
        cell: ({ row }) => (
          <time dateTime={row.original.updatedAt} className="whitespace-nowrap">
            {format.date(row.original.updatedAt)}
          </time>
        ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('column.actions')}</span>,
        meta: { headerClassName: 'text-right', cellClassName: 'text-right' },
        cell: ({ row }) => <KeyActions definition={row.original} />,
      },
    ],
    [t, tGroup, tValue, format],
  );
}
