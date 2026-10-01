'use client';

import type { ConsoleRole } from '@pintell/contracts';
import { DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { PlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { useFormat } from '@/lib/format/use-format';

import { useRoleColumns } from './role-columns';
import { RoleFormButton } from './role-form-dialog';
import { useOperatorRoles } from './use-operator-roles';
import { useRoles } from './use-roles';

const NO_ROLES: ConsoleRole[] = [];

/** Console roles (L-43): named sets of sections, created, edited and deleted here. */
export function RolesView() {
  const t = useTranslations('consoleAccess.roles');
  const tList = useTranslations('consoleLayout.list');
  const format = useFormat();
  const operator = useOperatorRoles();
  const query = useRoles();
  const roles = query.data?.items ?? NO_ROLES;
  const columns = useRoleColumns(format, operator, roles);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <RoleFormButton
            role={null}
            operator={operator}
            roles={roles}
            variant="default"
            icon={<PlusIcon aria-hidden="true" />}
            label={t('create')}
          />
        }
      />
      {query.isError && query.data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {query.isError && query.data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={roles}
          getRowId={(row) => row.id}
          loading={query.isPending}
          loadingLabel={tList('loading')}
          emptyState={<EmptyState title={t('empty')} />}
        />
      )}
    </div>
  );
}
