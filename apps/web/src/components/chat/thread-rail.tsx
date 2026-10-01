'use client';

import {
  Button,
  cn,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
} from '@pintell/ui';
import { MessageSquarePlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { useApiErrorMessage } from '@/lib/api/browser';
import { useConversations } from '@/lib/chat/queries';
import { routes } from '@/lib/routes';

import { ThreadRow } from './thread-row';

export interface ThreadRailProps {
  activeId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Too narrow for a column: the rail becomes a drawer over the thread. */
  drawer: boolean;
  onDeleted: (conversationId: string) => void;
}

function RailList({
  activeId,
  onPicked,
  onDeleted,
}: {
  activeId: string | null;
  onPicked: () => void;
  onDeleted: (id: string) => void;
}) {
  const t = useTranslations('webChat.rail');
  const describe = useApiErrorMessage();
  const conversations = useConversations();
  const items = conversations.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      <Button asChild variant="outline" className="h-10 justify-start">
        <Link href={routes.chat} onClick={onPicked}>
          <MessageSquarePlusIcon aria-hidden="true" />
          {t('new')}
        </Link>
      </Button>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {conversations.data === undefined ? (
          conversations.error === null ? (
            <div className="flex flex-col gap-2 p-1" aria-busy="true">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <p role="alert" className="text-destructive-foreground p-2 text-xs">
              {describe(conversations.error)}
            </p>
          )
        ) : items.length === 0 ? (
          <p className="text-muted-foreground p-2 text-xs">{t('empty')}</p>
        ) : (
          <ul aria-label={t('title')} className="flex flex-col gap-0.5">
            {items.map((conversation) => (
              <ThreadRow
                key={conversation.id}
                conversation={conversation}
                active={conversation.id === activeId}
                onPicked={onPicked}
                onDeleted={onDeleted}
              />
            ))}
          </ul>
        )}
        {conversations.hasNextPage ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 w-full"
            disabled={conversations.isFetchingNextPage}
            onClick={() => void conversations.fetchNextPage()}
          >
            {t('more')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Past conversations. Beside the thread when the chat column has room;
 * a drawer over it when it has not. Collapsed, the column stays in the DOM
 * (so the layout does not jump) but is `inert`: not focusable, not read.
 */
export function ThreadRail({ activeId, open, onOpenChange, drawer, onDeleted }: ThreadRailProps) {
  const t = useTranslations('webChat.rail');
  const common = useTranslations('common.action');
  if (drawer) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="left"
          closeLabel={common('close')}
          className="flex w-80 flex-col gap-0 p-0"
        >
          <SheetHeader className="border-b px-4 py-3">
            <SheetTitle>{t('title')}</SheetTitle>
            <SheetDescription className="sr-only">{t('description')}</SheetDescription>
          </SheetHeader>
          <RailList
            activeId={activeId}
            onPicked={() => {
              onOpenChange(false);
            }}
            onDeleted={onDeleted}
          />
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <aside
      id="chat-rail"
      aria-label={t('title')}
      inert={!open}
      className={cn(
        'bg-background flex shrink-0 flex-col overflow-hidden border-r transition-[width] duration-200 motion-reduce:transition-none',
        open ? 'w-72' : 'w-0 border-r-0',
      )}
    >
      <RailList activeId={activeId} onPicked={() => undefined} onDeleted={onDeleted} />
    </aside>
  );
}
