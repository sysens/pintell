'use client';

import type { ConsoleRole } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import { PencilIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import type { Formatters } from '@/lib/format/use-format';

import { ModuleBadges } from './access-labels';
import { DeleteRoleButton } from './delete-role-button';
import { RoleFormButton } from './role-form-dialog';
import type { OperatorRoles } from './self-impact';

const NUMERIC = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums' };

export function roleHref(id: string): string {
  return `/access/roles/${encodeURIComponent(id)}`;
}

/** Columns of the role list; the name opens the role with its members. */
export function useRoleColumns(
  format: Formatters,
  operator: OperatorRoles,
  roles: readonly ConsoleRole[],
): ColumnDef<ConsoleRole>[] {
  const t = useTranslations('consoleAccess.roles');
  const tValue = useTranslations('consoleLayout.value');

  return useMemo(
    () => [
      {
        id: 'name',
        header: t('name'),
        cell: ({ row }) => (
          <Link
            href={roleHref(row.original.id)}
            className="text-foreground font-semibold whitespace-nowrap underline-offset-4 hover:underline"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        id: 'description',
        header: t('about'),
        cell: ({ row }) => (
          <span className="text-muted-foreground block max-w-sm min-w-48 text-sm break-words">
            {row.original.description ?? tValue('empty')}
          </span>
        ),
      },
      {
        id: 'modules',
        header: t('modules'),
        cell: ({ row }) => (
          <ModuleBadges modules={row.original.modules} emptyLabel={t('noModules')} />
        ),
      },
      {
        id: 'members',
        header: t('members'),
        meta: NUMERIC,
        cell: ({ row }) => format.number(row.original.memberCount),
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
        meta: { headerClassName: 'w-px', cellClassName: 'whitespace-nowrap text-right' },
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <RoleFormButton
              role={row.original}
              operator={operator}
              roles={roles}
              variant="ghost"
              icon={<PencilIcon aria-hidden="true" />}
              label={t('edit')}
              ariaLabel={t('editLabel', { name: row.original.name })}
            />
            <DeleteRoleButton role={row.original} operator={operator} roles={roles} />
          </div>
        ),
      },
    ],
    [t, tValue, format, operator, roles],
  );
}
