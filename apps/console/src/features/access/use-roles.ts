'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/** Every console role with its sections: one list, shared by the three access screens. */
export function useRoles() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.roles,
    queryFn: ({ signal }) => api.console.roles.list({ signal }),
  });
}
