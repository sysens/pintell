'use client';

import { idSchema, type ConsoleRole } from '@pintell/contracts';
import { DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { schemaParam } from '@/lib/url-state/list-params';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { AddSuperAdminButton } from './super-admin-dialog';
import { useUserColumns } from './user-columns';
import { useOperatorRoles, useSuperAdminCount } from './use-operator-roles';
import { useRoles } from './use-roles';

const ONLY = 'true';

const PARAMS = {
  q: textParam,
  roleId: schemaParam(idSchema),
  superAdminOnly: enumParam([ONLY]),
  deactivatedOnly: enumParam([ONLY]),
  page: pageParam,
};

const NO_ROLES: readonly ConsoleRole[] = [];

/**
 * Console users (L-43): who can open the console, through which roles, with which sections;
 * super-admins grant and revoke super-admin and deactivate or reactivate accounts here.
 * People sign up themselves (Clerk); they appear here once they hold a role.
 */
export function UsersView() {
  const t = useTranslations('consoleAccess.users');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const operator = useOperatorRoles();
  const superAdmins = useSuperAdminCount();
  const rolesQuery = useRoles();
  const roles = rolesQuery.data?.items ?? NO_ROLES;
  const [params, setParams] = useUrlParams(PARAMS);
  const listParams = {
    q: params.q,
    roleId: params.roleId,
    superAdminOnly: params.superAdminOnly === ONLY ? true : undefined,
    deactivatedOnly: params.deactivatedOnly === ONLY ? true : undefined,
    page: params.page,
  };
  const query = useQuery({
    queryKey: queryKeys.users.list(listParams),
    queryFn: ({ signal }) => api.console.users.list(listParams, { signal }),
    placeholderData: keepPreviousData,
  });
  const columns = useUserColumns(format, operator, roles, superAdmins);
  const data = query.data;
  const onSearch = useCallback(
    (q: string | undefined) => {
      setParams({ q }, { history: 'replace' });
    },
    [setParams],
  );
  const { pagination, summary } = useListPagination(
    data === undefined ? undefined : { ...data, count: data.items.length },
    (page) => {
      setParams({ page });
    },
  );
  const filtered =
    params.q !== undefined ||
    params.roleId !== undefined ||
    params.superAdminOnly !== undefined ||
    params.deactivatedOnly !== undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={
          <>
            <p>{t('description')}</p>
            <p>{t('superAdminNote')}</p>
          </>
        }
        actions={<AddSuperAdminButton operatorId={operator.userId} />}
      />
      <FilterBar
        active={filtered}
        onClear={() => {
          setParams({
            q: undefined,
            roleId: undefined,
            superAdminOnly: undefined,
            deactivatedOnly: undefined,
          });
        }}
      >
        <SearchFilter
          label={t('search')}
          placeholder={t('searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SelectFilter
          label={t('role')}
          value={params.roleId}
          options={roles.map((role) => ({ value: role.id, label: role.name }))}
          onChange={(roleId) => {
            setParams({ roleId });
          }}
        />
        <SelectFilter
          label={t('access')}
          value={params.superAdminOnly}
          options={[{ value: ONLY, label: t('superAdminsOnly') }]}
          onChange={(superAdminOnly) => {
            setParams({ superAdminOnly });
          }}
        />
        <SelectFilter
          label={t('status')}
          value={params.deactivatedOnly}
          options={[{ value: ONLY, label: t('deactivatedOnly') }]}
          onChange={(deactivatedOnly) => {
            setParams({ deactivatedOnly });
          }}
        />
      </FilterBar>
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {query.isError && data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.id}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={<EmptyState title={t('empty')} />}
        />
      )}
    </div>
  );
}
