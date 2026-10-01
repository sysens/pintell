'use client';

import {
  Button,
  cn,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
} from '@pintell/ui';
import { ExternalLinkIcon, MessageSquareTextIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

import { Link, usePathname } from '@/i18n/navigation';
import { useCitationDock } from '@/lib/citations/dock-store';

import { fullChatHref, isChatPath, tenderOfPath } from './widget-scope';

/** The thread, the stream and the source viewer load on the first opening, never with the page. */
const ChatWidgetPanel = dynamic(() => import('./chat-widget-panel'), {
  ssr: false,
  loading: () => (
    <div className="flex flex-1 flex-col gap-3 p-4" aria-busy="true">
      <Skeleton className="h-24 w-full" />
      <Skeleton className="mt-auto h-20 w-full" />
    </div>
  ),
});

interface WidgetThread {
  /** The tender the thread was started on; another page's scope starts a new one. */
  scope: string | null;
  id: string;
}

/**
 * The floating chat (legacy ChatWidget): on a tender page it answers about
 * that tender, elsewhere about the whole archive. A modal side sheet, so focus
 * stays inside while it is open, Escape closes it and focus returns to the
 * button. It closes on navigation — an answer about the page just left would
 * cite documents no longer in view — and it is absent from the chat's own
 * pages. The launcher steps aside while the page's citation dock is open.
 */
export default function ChatWidget() {
  const t = useTranslations('webChat.widget');
  const pathname = usePathname();
  const docked = useCitationDock((state) => state.open !== null);
  const closeDock = useCitationDock((state) => state.close);
  // Open on one path only: navigating anywhere else closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [thread, setThread] = useState<WidgetThread | null>(null);
  const noticeId = tenderOfPath(pathname);
  const open = openOn === pathname;
  const conversationId = thread !== null && thread.scope === noticeId ? thread.id : null;

  const onStarted = useCallback(
    (id: string) => {
      setThread({ scope: noticeId, id });
    },
    [noticeId],
  );

  function onOpenChange(next: boolean): void {
    setOpenOn(next ? pathname : null);
    if (!next) {
      // A source opened from the widget belongs to it.
      closeDock();
    }
  }

  if (isChatPath(pathname)) {
    return null;
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          size="lg"
          className={cn(
            'shadow-overlay fixed right-4 bottom-4 z-40 h-12 rounded-full px-5 print:hidden',
            docked && !open && 'hidden',
          )}
        >
          <MessageSquareTextIcon aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t('open')}</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        closeLabel={t('close')}
        className="w-full gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <SheetHeader>
          <SheetTitle>{t('title')}</SheetTitle>
          <SheetDescription>
            {noticeId === null ? t('scopedArchive') : t('scopedTender')}
          </SheetDescription>
          <Link
            href={fullChatHref(conversationId, noticeId)}
            className="text-foreground inline-flex min-h-8 items-center gap-1 self-start text-xs font-medium underline-offset-2 hover:underline"
          >
            <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
            {t('openFull')}
          </Link>
        </SheetHeader>
        <ChatWidgetPanel
          conversationId={conversationId}
          noticeId={noticeId}
          onStarted={onStarted}
        />
      </SheetContent>
    </Sheet>
  );
}
