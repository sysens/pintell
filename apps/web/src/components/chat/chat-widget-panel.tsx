'use client';

import { Button, cn } from '@pintell/ui';
import { ArrowLeftIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CitationDock } from '@/components/citations/citation-dock';
import { useCitationDock } from '@/lib/citations/dock-store';

import { ChatThread } from './chat-thread';

export interface ChatWidgetPanelProps {
  conversationId: string | null;
  noticeId: string | null;
  onStarted: (conversationId: string) => void;
}

/**
 * The widget's body: the same thread the chat page shows. A cited passage
 * opens here, over the thread — behind a modal panel the page's own dock is
 * out of reach — and the thread stays mounted underneath, so an answer being
 * written keeps streaming while the reader checks a source.
 */
export default function ChatWidgetPanel({
  conversationId,
  noticeId,
  onStarted,
}: ChatWidgetPanelProps) {
  const t = useTranslations('webChat.widget');
  const cited = useCitationDock((state) => state.open);
  const close = useCitationDock((state) => state.close);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {cited === null ? null : (
        <section aria-label={cited.title} className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b px-3 py-1.5">
            <Button variant="ghost" size="sm" onClick={close}>
              <ArrowLeftIcon aria-hidden="true" />
              {t('back')}
            </Button>
            <h3 className="text-heading min-w-0 truncate text-sm font-semibold">{cited.title}</h3>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <CitationDock cited={cited} />
          </div>
        </section>
      )}
      <div className={cn('bg-background flex min-h-0 flex-1 flex-col', cited !== null && 'hidden')}>
        <ChatThread
          conversationId={conversationId}
          noticeId={noticeId}
          onStarted={onStarted}
          showScope={false}
        />
      </div>
    </div>
  );
}
