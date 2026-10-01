'use client';

import type { ConsoleRole, ConsoleUser } from '@pintell/contracts';
import { DataTable, EmptyState } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { SectionCard } from '@/components/data/section-card';
import { ToneBadge } from '@/components/data/tone-badge';
import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat, type Formatters } from '@/lib/format/use-format';
import { pageParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { PersonCell } from './access-labels';
import { AddMemberButton } from './add-member-dialog';
import { RemoveMemberButton } from './remove-member-button';
import type { OperatorRoles } from './self-impact';
import { useRemoveMember, type AccessMutation } from './use-access-mutations';

const PARAMS = { page: pageParam };

function useMemberColumns(
  format: Formatters,
  role: ConsoleRole,
  operator: OperatorRoles,
  roles: readonly ConsoleRole[],
  remove: AccessMutation<ConsoleUser>,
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
          row.original.isSuperAdmin ? <ToneBadge tone="info">{t('superAdmin')}</ToneBadge> : null,
      },
      {
        id: 'lastSignIn',
        header: t('lastSignIn'),
        cell: ({ row }) =>
          row.original.lastSignInAt === null ? (
            <span className="text-muted-foreground">{t('never')}</span>
          ) : (
            <time dateTime={row.original.lastSignInAt} className="whitespace-nowrap">
              {format.dateTime(row.original.lastSignInAt)}
            </time>
          ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">{t('actions')}</span>,
        meta: { headerClassName: 'w-px', cellClassName: 'text-right' },
        cell: ({ row }) => (
          <RemoveMemberButton
            role={role}
            member={row.original}
            operator={operator}
            roles={roles}
            mutation={remove}
          />
        ),
      },
    ],
    [t, format, role, operator, roles, remove],
  );
}

/** The people holding a role, a page at a time, with add and remove. */
export function RoleMembers({
  role,
  operator,
  roles,
}: {
  role: ConsoleRole;
  operator: OperatorRoles;
  roles: readonly ConsoleRole[];
}) {
  const t = useTranslations('consoleAccess.detail');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const [params, setParams] = useUrlParams(PARAMS);
  const listParams = { roleId: role.id, page: params.page ?? 1 };
  const query = useQuery({
    queryKey: queryKeys.users.list(listParams),
    queryFn: ({ signal }) => api.console.users.list(listParams, { signal }),
    placeholderData: keepPreviousData,
  });
  const remove = useRemoveMember(role);
  const columns = useMemberColumns(format, role, operator, roles, remove);
  const data = query.data;
  const { pagination, summary } = useListPagination(
    data === undefined ? undefined : { ...data, count: data.items.length },
    (page) => {
      setParams({ page });
    },
  );

  return (
    <SectionCard
      title={t('membersTitle')}
      description={t('membersDescription')}
      actions={<AddMemberButton role={role} operatorId={operator.userId} />}
      flush
    >
      {query.isError && data === undefined ? (
        <div className="p-4">
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <DataTable
          caption={t('membersCaption')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.id}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          skeletonRows={4}
          className="rounded-none border-0 shadow-none"
          emptyState={<EmptyState title={t('membersEmpty')} className="border-0" />}
        />
      )}
    </SectionCard>
  );
}
