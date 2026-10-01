import { QueryClient } from '@tanstack/react-query';

import { isClientError } from '@/lib/api/errors';

/** Up to two retries for network and 5xx failures; none for answers such as 403 or 404. */
export function shouldRetry(failureCount: number, error: Error): boolean {
  return !isClientError(error) && failureCount < 2;
}

/**
 * Tuned for operators: data counts as fresh for 10 s (enough to dedupe the requests of one
 * screen), is refetched when the window regains focus, and screens that watch live state
 * poll on top of that (see `lib/polling.ts`). Mutations never retry on their own: a queued
 * job or a status change must not be sent twice.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: true,
        retry: shouldRetry,
      },
      mutations: { retry: false },
    },
  });
}
