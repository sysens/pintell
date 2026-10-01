'use client';

import type { ExpertCard } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import type { ColumnDef } from '@tanstack/react-table';
import { EyeIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import type { Formatters } from '@/lib/format/use-format';

import { ExpertAvatar } from './expert-avatar';
import { useDeleteExpert } from './use-expert-mutations';
import { useRoleLabel } from './use-localized';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

export function expertHref(id: string): string {
  return `/experts/${encodeURIComponent(id)}`;
}

function ExpertRowActions({ expert }: { expert: ExpertCard }) {
  const t = useTranslations('consoleExperts.row');
  const remove = useDeleteExpert();
  const href = expertHref(expert.id);
  return (
    <div className="flex justify-end gap-1">
      <Button asChild variant="ghost" size="sm" className="px-2">
        <Link href={href}>
          <EyeIcon aria-hidden="true" />
          {t('view')}
        </Link>
      </Button>
      <Button asChild variant="ghost" size="sm" className="px-2">
        <Link href={`${href}/edit`}>
          <PencilIcon aria-hidden="true" />
          {t('edit')}
        </Link>
      </Button>
      <ConfirmActionButton
        mutation={remove}
        variables={{ id: expert.id, name: expert.fullName }}
        variant="ghost"
        className="text-destructive px-2"
        icon={<Trash2Icon aria-hidden="true" />}
        label={t('delete')}
        title={t('deleteTitle', { name: expert.fullName })}
        description={t('deleteBody')}
        destructive
      />
    </div>
  );
}

/** Columns of the directory: who, where they are filed, what they can fill, and when. */
export function useExpertColumns(format: Formatters): ColumnDef<ExpertCard>[] {
  const t = useTranslations('consoleExperts');
  const tValue = useTranslations('consoleLayout.value');
  const roleLabel = useRoleLabel();

  return useMemo(
    () => [
      {
        id: 'expert',
        header: t('columns.expert'),
        cell: ({ row }) => (
          <div className="flex max-w-md min-w-56 items-start gap-2.5">
            <ExpertAvatar
              name={row.original.fullName}
              photoUrl={row.original.photoUrl}
              alt=""
              className="size-9"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <Link
                href={expertHref(row.original.id)}
                className="text-foreground font-semibold underline-offset-4 hover:underline"
              >
                {row.original.fullName}
              </Link>
              {row.original.briefInfo === null ? null : (
                <span className="text-muted-foreground line-clamp-2 text-xs">
                  {row.original.briefInfo}
                </span>
              )}
            </div>
          </div>
        ),
      },
      {
        id: 'category',
        header: t('columns.category'),
        cell: ({ row }) => row.original.category?.name ?? tValue('empty'),
      },
      {
        id: 'roles',
        header: t('columns.roles'),
        cell: ({ row }) =>
          row.original.roles.length === 0 ? (
            tValue('empty')
          ) : (
            <ul className="flex min-w-48 flex-col gap-0.5 text-xs">
              {row.original.roles.map((role) => (
                <li key={role.slug}>{roleLabel(role)}</li>
              ))}
            </ul>
          ),
      },
      {
        id: 'languages',
        header: t('columns.languages'),
        cell: ({ row }) =>
          row.original.languages.length === 0 ? (
            tValue('empty')
          ) : (
            <ul className="flex max-w-56 flex-wrap gap-1">
              {row.original.languages.map((language) => (
                <li key={language.id} className="rounded-sm border px-1.5 text-xs leading-5">
                  {language.name}
                </li>
              ))}
            </ul>
          ),
      },
      {
        id: 'experience',
        header: t('columns.experience'),
        meta: NUMERIC,
        cell: ({ row }) =>
          row.original.experienceYears === null
            ? tValue('empty')
            : t('row.years', { count: row.original.experienceYears }),
      },
      {
        id: 'updated',
        header: t('columns.updated'),
        cell: ({ row }) => (
          <time dateTime={row.original.updatedAt} className="whitespace-nowrap">
            {format.date(row.original.updatedAt)}
          </time>
        ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('columns.actions')}</span>,
        meta: { cellClassName: 'text-right' },
        cell: ({ row }) => <ExpertRowActions expert={row.original} />,
      },
    ],
    [t, tValue, roleLabel, format],
  );
}
