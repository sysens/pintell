'use client';

import type { ChatMessage, Conversation } from '@pintell/contracts';
import { Button, Skeleton } from '@pintell/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { useApiErrorMessage } from '@/lib/api/browser';
import { useChatHandoff } from '@/lib/chat/handoff-store';
import { chatKeys, chronological, useMe, useMessages } from '@/lib/chat/queries';
import { useChatStream } from '@/lib/chat/use-chat-stream';

import { ChatComposer } from './chat-composer';
import { StoredMessage } from './chat-message';
import { LiveTurn } from './live-turn';
import { QuotaNote } from './quota-note';
import { ScopeNote } from './scope-note';
import { StarterQuestions } from './starter-questions';

export interface ChatThreadProps {
  conversationId: string | null;
  /** Tender scope of a new thread (`?notice=`, the widget's page); an existing thread carries its own. */
  noticeId: string | null;
  /** The first answer created the thread: the chat page moves to its address, the widget keeps it. */
  onStarted: (conversationId: string) => void;
  /** The tender scope line and its way out; the widget states its scope in its own header. */
  showScope?: boolean;
}

/** The open thread: older pages on demand, stored turns, the live turn and the composer. */
export function ChatThread({
  conversationId,
  noticeId,
  onStarted,
  showScope = true,
}: ChatThreadProps) {
  const t = useTranslations('webChat.thread');
  const describe = useApiErrorMessage();
  const queryClient = useQueryClient();
  const messages = useMessages(conversationId);
  const me = useMe();
  const scroller = useRef<HTMLDivElement | null>(null);
  const previousHeight = useRef<number | null>(null);

  const onAnswer = useCallback(
    (_message: ChatMessage, conversation: Conversation) => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
      void queryClient.invalidateQueries({ queryKey: chatKeys.messages(conversation.id) });
      void queryClient.invalidateQueries({ queryKey: chatKeys.me });
      if (conversationId === null) {
        onStarted(conversation.id);
      }
    },
    [conversationId, onStarted, queryClient],
  );
  const onFirstEvent = useCallback(() => {
    if (noticeId !== null) {
      useChatHandoff.getState().take(noticeId);
    }
  }, [noticeId]);
  const stream = useChatStream(onAnswer, onFirstEvent);
  const { live, ask, stop } = stream;

  const stored = useMemo(() => chronological(messages.data?.pages ?? []), [messages.data]);
  const scope = conversationId === null ? noticeId : null;

  // The thread a live answer belongs to; undefined while nothing was asked.
  const owner = useRef<string | null | undefined>(undefined);

  // A question handed over from a tender page is sent once the thread is ready.
  useEffect(() => {
    const handoff =
      noticeId === null || conversationId !== null ? null : useChatHandoff.getState().pending;
    if (handoff !== null && handoff.noticeId === noticeId) {
      owner.current = null;
      void ask(handoff.question, { noticeId });
    }
  }, [ask, conversationId, noticeId]);

  // Opening another thread aborts the answer being written in this one; the
  // thread an answer just created (the address is replaced) keeps it.
  const liveConversation = live?.conversation?.id ?? null;
  useEffect(() => {
    if (owner.current === undefined || owner.current === conversationId) {
      return;
    }
    if (liveConversation !== null && liveConversation === conversationId) {
      owner.current = conversationId;
      return;
    }
    owner.current = undefined;
    stop();
  }, [conversationId, liveConversation, stop]);

  // Prepending older messages keeps the reader where they were.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box !== null && previousHeight.current !== null) {
      box.scrollTop += box.scrollHeight - previousHeight.current;
      previousHeight.current = null;
    }
  }, [messages.data?.pages.length]);

  useLayoutEffect(() => {
    const box = scroller.current;
    if (box !== null && live !== null) {
      box.scrollTop = box.scrollHeight;
    }
  }, [live]);

  const showLive =
    live !== null &&
    !(live.message !== null && stored.some((message) => message.id === live.message?.id));
  // Said, never enforced here: a question the archive already answered still costs nothing.
  const quotaExhausted = live?.error?.code === 'quota_exhausted' || me.data?.quota?.remaining === 0;

  function send(question: string): void {
    owner.current = conversationId;
    void ask(
      question,
      conversationId === null ? (scope === null ? {} : { noticeId: scope }) : { conversationId },
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="@container mx-auto flex max-w-3xl flex-col gap-6">
          {scope === null || !showScope ? null : <ScopeNote noticeId={scope} />}
          {messages.hasNextPage ? (
            <Button
              variant="ghost"
              size="sm"
              className="self-center"
              disabled={messages.isFetchingNextPage}
              onClick={() => {
                previousHeight.current = scroller.current?.scrollHeight ?? null;
                void messages.fetchNextPage();
              }}
            >
              {t('older')}
            </Button>
          ) : null}
          {conversationId !== null && messages.data === undefined ? (
            messages.error === null ? (
              <div className="flex flex-col gap-4" aria-busy="true">
                <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
                <Skeleton className="h-32 w-full rounded-lg" />
              </div>
            ) : (
              <p role="alert" className="text-destructive-foreground text-sm">
                {describe(messages.error)}
              </p>
            )
          ) : null}
          {conversationId === null && live === null ? (
            <div className="flex flex-col gap-8 py-4 @2xl:py-12">
              <div className="flex max-w-xl flex-col gap-2">
                <h2 className="text-heading text-2xl font-semibold tracking-tight text-balance @2xl:text-3xl">
                  {t('emptyTitle')}
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  {scope === null ? t('emptyBody') : t('emptyScoped')}
                </p>
              </div>
              <StarterQuestions scoped={scope !== null} onAsk={send} />
            </div>
          ) : null}
          {stored.map((message) => (
            <StoredMessage key={message.id} message={message} />
          ))}
          {showLive ? (
            <LiveTurn
              live={live}
              onRetry={() => {
                send(live.question);
              }}
            />
          ) : null}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-1.5 px-2 pt-2 sm:px-6">
        <QuotaNote quota={me.data?.quota ?? null} exhausted={quotaExhausted} />
        <ChatComposer
          key={conversationId ?? 'new'}
          streaming={live?.status === 'streaming'}
          onAsk={send}
          onStop={stop}
        />
      </div>
    </div>
  );
}
