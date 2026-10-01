'use client';

import type { ChatMessage, Conversation, Me } from '@pintell/contracts';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseQueryResult,
} from '@tanstack/react-query';

import { useApiClient } from '@/lib/api/browser';

const PAGE = 20;

export const chatKeys = {
  conversations: ['chat', 'conversations'] as const,
  messages: (conversationId: string) => ['chat', 'messages', conversationId] as const,
  me: ['me'] as const,
};

type ConversationPages = InfiniteData<
  { items: Conversation[]; nextCursor: string | null },
  string | undefined
>;

/** Saved threads, most recently updated first, a page at a time. */
export function useConversations() {
  const api = useApiClient();
  return useInfiniteQuery({
    queryKey: chatKeys.conversations,
    queryFn: ({ pageParam, signal }) =>
      api.chat.conversations(
        pageParam === undefined ? { limit: PAGE } : { cursor: pageParam, limit: PAGE },
        { signal },
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/**
 * One thread's messages. The first page is the newest; each next page walks
 * back in time and is prepended, so the display order is the pages reversed.
 */
export function useMessages(conversationId: string | null) {
  const api = useApiClient();
  return useInfiniteQuery({
    queryKey: chatKeys.messages(conversationId ?? ''),
    queryFn: ({ pageParam, signal }) =>
      api.chat.messages(
        conversationId ?? '',
        pageParam === undefined ? { limit: PAGE } : { cursor: pageParam, limit: PAGE },
        {
          signal,
        },
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: conversationId !== null,
    staleTime: 5 * 60_000,
  });
}

export function chronological(pages: readonly { items: ChatMessage[] }[]): ChatMessage[] {
  return [...pages].reverse().flatMap((page) => page.items);
}

/** The viewer and the organization's allowance (`remaining` tokens this period). */
export function useMe(): UseQueryResult<Me> {
  const api = useApiClient();
  return useQuery({
    queryKey: chatKeys.me,
    queryFn: ({ signal }) => api.organization.me({ signal }),
  });
}

function replaceConversation(
  data: ConversationPages | undefined,
  updated: Conversation,
): ConversationPages | undefined {
  if (data === undefined) {
    return data;
  }
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => (item.id === updated.id ? updated : item)),
    })),
  };
}

export function useRenameConversation() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) => api.chat.rename(id, { title }),
    onSuccess: (updated) => {
      queryClient.setQueryData<ConversationPages>(chatKeys.conversations, (data) =>
        replaceConversation(data, updated),
      );
    },
  });
}

export function useDeleteConversation() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.chat.remove(id),
    onSuccess: (_result, id) => {
      queryClient.setQueryData<ConversationPages>(chatKeys.conversations, (data) =>
        data === undefined
          ? data
          : {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                items: page.items.filter((item) => item.id !== id),
              })),
            },
      );
      queryClient.removeQueries({ queryKey: chatKeys.messages(id) });
    },
  });
}
