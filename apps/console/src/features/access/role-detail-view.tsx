'use client';

import type { ConsoleRole } from '@pintell/contracts';
import { Button, EmptyState, PageHeader, Skeleton } from '@pintell/ui';
import { ArrowLeftIcon, PencilIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { SectionCard } from '@/components/data/section-card';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { useFormat } from '@/lib/format/use-format';

import { ModuleBadges } from './access-labels';
import { DeleteRoleButton } from './delete-role-button';
import { RoleFormButton } from './role-form-dialog';
import { RoleMembers } from './role-members';
import type { OperatorRoles } from './self-impact';
import { useOperatorRoles } from './use-operator-roles';
import { useRoles } from './use-roles';

const ROLES_PATH = '/access/roles';

function BackLink() {
  const t = useTranslations('consoleAccess.detail');
  return (
    <Button asChild variant="link" size="sm" className="h-auto self-start px-0">
      <Link href={ROLES_PATH}>
        <ArrowLeftIcon aria-hidden="true" />
        {t('back')}
      </Link>
    </Button>
  );
}

function RoleDetail({
  role,
  roles,
  operator,
}: {
  role: ConsoleRole;
  roles: readonly ConsoleRole[];
  operator: OperatorRoles;
}) {
  const t = useTranslations('consoleAccess');
  const format = useFormat();
  const router = useRouter();
  return (
    <>
      <PageHeader
        title={role.name}
        description={role.description ?? undefined}
        meta={
          <>
            <span className="font-semibold">
              {t('detail.memberCount', { count: role.memberCount })}
            </span>
            <span className="text-muted-foreground">
              {t('detail.created', { date: format.date(role.createdAt) })}
            </span>
            <span className="text-muted-foreground">
              {t('detail.updated', { date: format.dateTime(role.updatedAt) })}
            </span>
          </>
        }
        actions={
          <>
            <RoleFormButton
              role={role}
              operator={operator}
              roles={roles}
              icon={<PencilIcon aria-hidden="true" />}
              label={t('roles.edit')}
              ariaLabel={t('roles.editLabel', { name: role.name })}
            />
            <DeleteRoleButton
              role={role}
              operator={operator}
              roles={roles}
              variant="outline"
              onDeleted={() => {
                router.push(ROLES_PATH);
              }}
            />
          </>
        }
      />
      <SectionCard title={t('detail.modules')}>
        <ModuleBadges modules={role.modules} emptyLabel={t('detail.noModules')} />
      </SectionCard>
      <RoleMembers role={role} operator={operator} roles={roles} />
    </>
  );
}

/** One console role: the sections it grants and the people holding it. */
export function RoleDetailView({ id }: { id: string }) {
  const t = useTranslations('consoleAccess.detail');
  const operator = useOperatorRoles();
  const query = useRoles();

  if (query.data === undefined) {
    return (
      <div className="flex flex-col gap-4" aria-busy={!query.isError}>
        <BackLink />
        {query.isError ? (
          <QueryError error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <>
            <Skeleton className="h-10 w-80" />
            <Skeleton className="h-24" />
            <Skeleton className="h-64" />
          </>
        )}
      </div>
    );
  }

  const roles = query.data.items;
  const role = roles.find((item) => item.id === id);
  return (
    <div className="flex flex-col gap-4">
      <BackLink />
      {query.isError ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {role === undefined ? (
        <EmptyState title={t('notFound')} />
      ) : (
        <RoleDetail role={role} roles={roles} operator={operator} />
      )}
    </div>
  );
}
