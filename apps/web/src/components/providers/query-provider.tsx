'use client';

import { useAuth } from '@clerk/nextjs';
import { QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { retryDelayMs, shouldRetryQuery } from '@/lib/api/errors';

import { cacheOwner, QueryScope } from './query-scope';

/** Fresh for a minute (the server caches public reads for as long); 4xx never retried. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        retry: shouldRetryQuery,
        retryDelay: retryDelayMs,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
}

/**
 * TanStack Query for the page, scoped to the signed-in user and their active
 * organization. A pending session (no organization chosen yet) counts as
 * signed out, as the API treats it, so finishing onboarding starts a new cache.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const { userId, orgId } = useAuth();
  return (
    <QueryScope owner={cacheOwner(userId, orgId)} createClient={createQueryClient}>
      {children}
    </QueryScope>
  );
}
