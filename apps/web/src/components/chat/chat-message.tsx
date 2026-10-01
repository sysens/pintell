'use client';

import type { ChatMessage } from '@pintell/contracts';
import { IconTile } from '@pintell/ui';
import { BookOpenTextIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { memo, type ReactNode } from 'react';

import { ChatAnswerView } from './chat-answer-view';

export function QuestionBubble({ text }: { text: string }) {
  const t = useTranslations('webChat.thread');
  return (
    <div className="flex justify-end">
      <p className="bg-muted text-foreground max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line">
        <span className="sr-only">{t('you')}: </span>
        {text}
      </p>
    </div>
  );
}

/**
 * The frame of an answer: a monochrome mark for "read from the archive" on
 * the left, the answer beside it. No card around it; the sources below the
 * text carry the borders.
 */
export function AnswerFrame({
  label,
  busy = false,
  children,
}: {
  label: string;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <article aria-label={label} aria-busy={busy} className="flex items-start gap-3">
      <IconTile variant="outline" size="sm" radius="full" className="text-foreground mt-0.5">
        <BookOpenTextIcon aria-hidden="true" />
      </IconTile>
      <div className="flex min-w-0 flex-1 flex-col gap-2">{children}</div>
    </article>
  );
}

function StoredMessageView({ message }: { message: ChatMessage }) {
  const t = useTranslations('webChat.thread');
  if (message.role === 'user') {
    return <QuestionBubble text={message.text} />;
  }
  return (
    <AnswerFrame label={t('answer')}>
      <ChatAnswerView
        claims={message.claims}
        sources={message.sources}
        draft={null}
        streaming={false}
        unsupportedClaims={message.unsupportedClaims}
        retrieval={message.retrieval}
        degradedReason={message.degradedReason}
        unanswered={message.unanswered ?? null}
      />
    </AnswerFrame>
  );
}

/** One stored turn, rendered by the same answer view as the live one. */
export const StoredMessage = memo(StoredMessageView);
