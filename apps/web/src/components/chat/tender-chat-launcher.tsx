'use client';

import { Button, Label, Textarea } from '@pintell/ui';
import { ArrowRightIcon, MessageSquareTextIcon } from 'lucide-react';
import { type KeyboardEvent, useId, useState, type SyntheticEvent } from 'react';

import { SectionCard } from '@/components/common/section-card';
import { useRouter } from '@/i18n/navigation';
import { useChatHandoff } from '@/lib/chat/handoff-store';
import { routes } from '@/lib/routes';

export interface TenderChatLauncherLabels {
  title: string;
  label: string;
  placeholder: string;
  submit: string;
  hint: string;
}

/**
 * "Ask about this tender": a question box on the tender page that hands the
 * question to the full chat, scoped to this notice. It stays tiny — the chat
 * itself (streaming, citations, the PDF viewer) loads only on the chat page.
 */
export function TenderChatLauncher({
  tenderId,
  labels,
}: {
  tenderId: string;
  labels: TenderChatLauncherLabels;
}) {
  const id = useId();
  const router = useRouter();
  const hand = useChatHandoff((state) => state.hand);
  const [question, setQuestion] = useState('');

  function submit(event?: SyntheticEvent<HTMLFormElement>): void {
    event?.preventDefault();
    const trimmed = question.trim();
    if (trimmed === '') {
      return;
    }
    hand({ noticeId: tenderId, question: trimmed.slice(0, 2000) });
    router.push(`${routes.chat}?${new URLSearchParams({ notice: tenderId }).toString()}`);
  }

  /** As in the chat's own box: Enter sends, Shift+Enter breaks the line. */
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <SectionCard
      title={
        <>
          <MessageSquareTextIcon aria-hidden="true" />
          {labels.title}
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-2.5">
        <Label htmlFor={id} className="text-muted-foreground text-xs font-medium">
          {labels.label}
        </Label>
        <Textarea
          id={id}
          value={question}
          maxLength={2000}
          rows={3}
          placeholder={labels.placeholder}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setQuestion(event.target.value);
          }}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={question.trim() === ''}
          className="h-11 w-full sm:h-9"
        >
          {labels.submit}
          <ArrowRightIcon aria-hidden="true" />
        </Button>
        <p className="text-muted-foreground text-xs leading-relaxed">{labels.hint}</p>
      </form>
    </SectionCard>
  );
}
