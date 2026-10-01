'use client';

import { MAX_PAGE_SIZE } from '@pintell/contracts';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useConsoleAccess } from '@/lib/access/context';

import type { OperatorRoles } from './self-impact';

/**
 * The access screens open to super-admins only, so the operator's own record is on the
 * first page of super-admins; `GET /v1/me` reports modules but not the roles behind them.
 */
const SUPER_ADMINS = { superAdminOnly: true, pageSize: MAX_PAGE_SIZE } as const;

const NO_ROLES: readonly string[] = [];

/**
 * The signed-in operator with the roles they hold, for the self-lockout warnings. Until
 * the record arrives the roles are empty; a change to the operator's own membership is
 * still recognised by their user id, and the API refuses a self-lockout in any case.
 */
export function useOperatorRoles(): OperatorRoles {
  const { userId } = useConsoleAccess();
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.users.list(SUPER_ADMINS),
    queryFn: ({ signal }) => api.console.users.list(SUPER_ADMINS, { signal }),
  });
  const roleIds = useMemo(
    () =>
      query.data?.items.find((user) => user.id === userId)?.roles.map((role) => role.id) ??
      NO_ROLES,
    [query.data, userId],
  );
  return useMemo(() => ({ userId, roleIds }), [userId, roleIds]);
}

/**
 * How many super-admins there are (the same cached list), so the last one's revoke and
 * deactivate can be disabled up front; the API refuses them in any case.
 */
export function useSuperAdminCount(): number | null {
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.users.list(SUPER_ADMINS),
    queryFn: ({ signal }) => api.console.users.list(SUPER_ADMINS, { signal }),
  });
  return query.data === undefined ? null : query.data.total;
}
