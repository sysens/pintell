'use client';

import { Skeleton } from '@pintell/ui';
import dynamic from 'next/dynamic';

/**
 * The chat, loaded only on the chat pages: its code (streaming, the dock, the
 * PDF viewer behind it) never reaches public pages' bundles.
 */
export const ChatShellLazy = dynamic(() => import('./chat-shell'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[calc(100dvh-4rem)] gap-4 p-4" aria-busy="true">
      <Skeleton className="hidden h-full w-72 md:block" />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="mt-auto h-20 w-full" />
      </div>
    </div>
  ),
});
