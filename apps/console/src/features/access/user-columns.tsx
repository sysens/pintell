'use client';

import type { ConsoleRole, ConsoleUser } from '@pintell/contracts';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { ToneBadge } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';

import { ModuleBadges, PersonCell } from './access-labels';
import { ManageRolesButton } from './manage-roles-dialog';
import { roleHref } from './role-columns';
import type { OperatorRoles } from './self-impact';
import { UserActions } from './user-actions';

function Instant({ iso, format }: { iso: string; format: (iso: string) => string }) {
  return (
    <time dateTime={iso} className="whitespace-nowrap">
      {format(iso)}
    </time>
  );
}

/** Columns of the console user list; roles link to their role page. */
export function useUserColumns(
  format: Formatters,
  operator: OperatorRoles,
  roles: readonly ConsoleRole[],
  superAdmins: number | null,
): ColumnDef<ConsoleUser>[] {
  const t = useTranslations('consoleAccess.users');

  return useMemo(
    () => [
      {
        id: 'person',
        header: t('user'),
        cell: ({ row }) => (
          <PersonCell user={row.original} you={row.original.id === operator.userId} />
        ),
      },
      {
        id: 'superAdmin',
        header: t('superAdmin'),
        cell: ({ row }) =>
          row.original.deactivatedAt !== null ? (
            <ToneBadge tone="danger">{t('deactivated')}</ToneBadge>
          ) : row.original.isSuperAdmin ? (
            <ToneBadge tone="info">{t('superAdmin')}</ToneBadge>
          ) : null,
      },
      {
        id: 'roles',
        header: t('roles'),
        cell: ({ row }) =>
          row.original.roles.length === 0 ? (
            <span className="text-muted-foreground text-xs">{t('noRoles')}</span>
          ) : (
            <ul className="flex max-w-xs flex-wrap gap-x-2 gap-y-0.5">
              {row.original.roles.map((role) => (
                <li key={role.id}>
                  <Link
                    href={roleHref(role.id)}
                    className="text-foreground text-sm underline-offset-4 hover:underline"
                  >
                    {role.name}
                  </Link>
                </li>
              ))}
            </ul>
          ),
      },
      {
        id: 'modules',
        header: t('modules'),
        cell: ({ row }) =>
          row.original.isSuperAdmin ? (
            <span className="text-sm font-semibold">{t('allModules')}</span>
          ) : (
            <ModuleBadges modules={row.original.modules} emptyLabel={t('noModules')} />
          ),
      },
      {
        id: 'lastSignIn',
        header: t('lastSignIn'),
        cell: ({ row }) =>
          row.original.lastSignInAt === null ? (
            <span className="text-muted-foreground">{t('never')}</span>
          ) : (
            <Instant iso={row.original.lastSignInAt} format={format.dateTime} />
          ),
      },
      {
        id: 'created',
        header: t('created'),
        cell: ({ row }) => <Instant iso={row.original.createdAt} format={format.date} />,
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('actions')}</span>,
        meta: { headerClassName: 'w-px', cellClassName: 'text-right' },
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            {row.original.deactivatedAt === null ? (
              <ManageRolesButton user={row.original} roles={roles} operator={operator} />
            ) : null}
            <UserActions
              user={row.original}
              operatorId={operator.userId}
              superAdmins={superAdmins}
            />
          </div>
        ),
      },
    ],
    [t, format, operator, roles, superAdmins],
  );
}
