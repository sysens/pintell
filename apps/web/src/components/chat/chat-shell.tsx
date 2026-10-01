'use client';

import { idSchema, noticeIdSchema } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';

import { DockSplit } from '@/components/citations/dock-split';
import { useRouter } from '@/i18n/navigation';
import { useElementWidth } from '@/lib/dom/viewport';
import { routes } from '@/lib/routes';

import { ChatThread } from './chat-thread';
import { ThreadRail } from './thread-rail';

/** Below this the chat column cannot hold the 18rem rail and a readable thread side by side. */
const RAIL_COLUMN_MIN_PX = 800;

/**
 * The chat (legacy L-60): thread rail, the open thread and the citation dock.
 * Mounted once by the chat layout, so moving between threads keeps the rail
 * and never reloads the page. Whether the rail is a column or a drawer is
 * decided by the width this page actually has (the dock takes some), not by
 * the window's.
 */
export default function ChatShell() {
  const t = useTranslations('webChat.rail');
  const params = useParams<{ conversationId?: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const parsedId = idSchema.safeParse(params.conversationId);
  const conversationId = parsedId.success ? parsedId.data : null;
  const parsedNotice = noticeIdSchema.safeParse(search.get('notice'));
  const noticeId = parsedNotice.success ? parsedNotice.data : null;
  const shell = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(shell);
  const drawer = width > 0 && width < RAIL_COLUMN_MIN_PX;
  const [columnOpen, setColumnOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const open = drawer ? drawerOpen : columnOpen;
  const setOpen = drawer ? setDrawerOpen : setColumnOpen;

  const onDeleted = useCallback(
    (deletedId: string) => {
      if (deletedId === conversationId) {
        router.push(routes.chat);
      }
    },
    [conversationId, router],
  );
  const onStarted = useCallback(
    (startedId: string) => {
      router.replace(`${routes.chat}/${encodeURIComponent(startedId)}`);
    },
    [router],
  );

  return (
    <DockSplit>
      <div ref={shell} className="flex h-[calc(100dvh-4rem)] min-h-[28rem]">
        <ThreadRail
          activeId={conversationId}
          open={open}
          onOpenChange={setOpen}
          drawer={drawer}
          onDeleted={onDeleted}
        />
        <div className="bg-background flex min-w-0 flex-1 flex-col">
          <div className="bg-background flex h-12 shrink-0 items-center gap-2 border-b px-3">
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={open}
              aria-controls={drawer ? undefined : 'chat-rail'}
              onClick={() => {
                setOpen(!open);
              }}
            >
              {open ? (
                <PanelLeftCloseIcon aria-hidden="true" />
              ) : (
                <PanelLeftOpenIcon aria-hidden="true" />
              )}
              {open ? t('hide') : t('show')}
            </Button>
          </div>
          <ChatThread conversationId={conversationId} noticeId={noticeId} onStarted={onStarted} />
        </div>
      </div>
    </DockSplit>
  );
}
