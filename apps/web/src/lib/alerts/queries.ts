'use client';

import { isApiRequestError } from '@pintell/api-client';
import type { NotificationListResponse, SavedSearch } from '@pintell/contracts';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';

import { useApiClient } from '@/lib/api/browser';
import { isAccessCode } from '@/lib/api/errors';

export const alertKeys = {
  unread: ['notifications', 'unread'] as const,
  feed: (unreadOnly: boolean) => ['notifications', 'feed', unreadOnly] as const,
  feeds: ['notifications', 'feed'] as const,
  savedSearches: ['saved-searches'] as const,
};

/** Refusals that mean "not a confirmed member": the bell hides instead of retrying. */
export function isRefusal(error: Error | null): boolean {
  return error !== null && isApiRequestError(error) && isAccessCode(error.code);
}

/** The unread count for the header bell; polled by the bell itself, only while the tab is visible. */
export function useUnreadCount() {
  const api = useApiClient();
  return useQuery({
    queryKey: alertKeys.unread,
    queryFn: async ({ signal }) =>
      (await api.notifications.list({ limit: 1, unreadOnly: true }, { signal })).unreadCount,
    staleTime: 30_000,
    retry: false,
  });
}

export function useNotificationFeed(unreadOnly: boolean) {
  const api = useApiClient();
  return useInfiniteQuery({
    queryKey: alertKeys.feed(unreadOnly),
    queryFn: ({ pageParam, signal }) =>
      api.notifications.list(
        {
          limit: 20,
          ...(pageParam === undefined ? {} : { cursor: pageParam }),
          ...(unreadOnly ? { unreadOnly: true } : {}),
        },
        { signal },
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

type Feed = InfiniteData<NotificationListResponse, string | undefined>;

/** Marks some notifications (or all) read and updates the feed and the bell from the answer. */
export function useMarkRead() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (target: { ids: string[] } | { all: true }) => api.notifications.markRead(target),
    onSuccess: (result, target) => {
      const readAt = new Date().toISOString();
      const ids = 'ids' in target ? new Set(target.ids) : null;
      queryClient.setQueriesData<Feed>({ queryKey: alertKeys.feeds }, (data) =>
        data === undefined
          ? data
          : {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                unreadCount: result.unreadCount,
                items: page.items.map((item) =>
                  item.readAt === null && (ids === null || ids.has(item.id))
                    ? { ...item, readAt }
                    : item,
                ),
              })),
            },
      );
      queryClient.setQueryData(alertKeys.unread, result.unreadCount);
    },
  });
}

export function useSavedSearches() {
  const api = useApiClient();
  return useQuery({
    queryKey: alertKeys.savedSearches,
    queryFn: async ({ signal }) => (await api.savedSearches.list({ signal })).items,
  });
}

function replaced(
  list: readonly SavedSearch[] | undefined,
  saved: SavedSearch,
): SavedSearch[] | undefined {
  return list?.map((item) => (item.id === saved.id ? saved : item));
}

export function useUpdateSavedSearch() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: { name?: string; frequency?: SavedSearch['frequency'] };
    }) => api.savedSearches.update(id, patch),
    onSuccess: (saved) => {
      queryClient.setQueryData<SavedSearch[]>(alertKeys.savedSearches, (list) =>
        replaced(list, saved),
      );
    },
  });
}

export function useDeleteSavedSearch() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.savedSearches.remove(id),
    onSuccess: (_result, id) => {
      queryClient.setQueryData<SavedSearch[]>(alertKeys.savedSearches, (list) =>
        list?.filter((item) => item.id !== id),
      );
    },
  });
}
