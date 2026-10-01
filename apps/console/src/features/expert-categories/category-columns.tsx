'use client';

import type { ExpertCategory } from '@pintell/contracts';
import { Button, Switch } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowDownIcon, ArrowUpIcon, PencilIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ToneBadge } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';

import { DeleteCategoryButton } from './category-delete-button';
import type { MoveDirection } from './category-order';
import { useUpdateCategory } from './use-category-mutations';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

/** Ids of the move buttons, so focus can follow a row to its new place. */
export function moveButtonId(categoryId: string, direction: MoveDirection): string {
  return `category-${categoryId}-${direction}`;
}

function StatusCell({ category }: { category: ExpertCategory }) {
  const t = useTranslations('consoleExperts.categories');
  const toggle = useUpdateCategory((saved) =>
    saved.isActive ? t('activated', { name: saved.name }) : t('deactivated', { name: saved.name }),
  );
  return (
    <div className="flex items-center gap-2">
      <Switch
        checked={category.isActive}
        disabled={toggle.isPending}
        aria-label={t('toggle', { name: category.name })}
        onCheckedChange={(isActive) => {
          toggle.mutate({ id: category.id, body: { isActive } });
        }}
      />
      <ToneBadge tone={category.isActive ? 'success' : 'neutral'}>
        {category.isActive ? t('active') : t('inactive')}
      </ToneBadge>
    </div>
  );
}

export interface CategoryColumnsOptions {
  /** The list in display order, to know which rows can move. */
  sorted: readonly ExpertCategory[];
  moving: boolean;
  onMove: (category: ExpertCategory, direction: MoveDirection) => void;
  onEdit: (category: ExpertCategory) => void;
  format: Formatters;
}

export function useCategoryColumns({
  sorted,
  moving,
  onMove,
  onEdit,
  format,
}: CategoryColumnsOptions): ColumnDef<ExpertCategory>[] {
  const t = useTranslations('consoleExperts.categories');
  return useMemo(
    () => [
      {
        id: 'order',
        header: t('order'),
        cell: ({ row }) => {
          const index = sorted.findIndex((item) => item.id === row.original.id);
          const name = row.original.name;
          return (
            <div className="flex gap-1">
              <Button
                id={moveButtonId(row.original.id, 'up')}
                variant="ghost"
                size="icon-sm"
                aria-label={t('moveUp', { name })}
                disabled={moving || index <= 0}
                onClick={() => {
                  onMove(row.original, 'up');
                }}
              >
                <ArrowUpIcon aria-hidden="true" />
              </Button>
              <Button
                id={moveButtonId(row.original.id, 'down')}
                variant="ghost"
                size="icon-sm"
                aria-label={t('moveDown', { name })}
                disabled={moving || index === sorted.length - 1}
                onClick={() => {
                  onMove(row.original, 'down');
                }}
              >
                <ArrowDownIcon aria-hidden="true" />
              </Button>
            </div>
          );
        },
      },
      {
        id: 'name',
        header: t('name'),
        cell: ({ row }) => <span className="font-semibold">{row.original.name}</span>,
      },
      {
        id: 'status',
        header: t('status'),
        cell: ({ row }) => <StatusCell category={row.original} />,
      },
      {
        id: 'position',
        header: t('position'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.position),
      },
      {
        id: 'experts',
        header: t('experts'),
        meta: NUMERIC,
        cell: ({ row }) =>
          row.original.expertCount === 0 ? (
            format.number(0)
          ) : (
            <Link
              href={`/experts?${new URLSearchParams({ category: row.original.id }).toString()}`}
              className="text-foreground font-semibold underline-offset-4 hover:underline"
            >
              <span>{format.number(row.original.expertCount)}</span>
              <span className="sr-only">{t('showExperts', { name: row.original.name })}</span>
            </Link>
          ),
      },
      {
        id: 'updated',
        header: t('updated'),
        cell: ({ row }) => (
          <time dateTime={row.original.updatedAt} className="whitespace-nowrap">
            {format.date(row.original.updatedAt)}
          </time>
        ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('actions')}</span>,
        meta: { cellClassName: 'text-right' },
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="px-2"
              onClick={() => {
                onEdit(row.original);
              }}
            >
              <PencilIcon aria-hidden="true" />
              {t('edit')}
            </Button>
            <DeleteCategoryButton category={row.original} />
          </div>
        ),
      },
    ],
    [t, sorted, moving, onMove, onEdit, format],
  );
}
