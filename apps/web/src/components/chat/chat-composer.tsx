'use client';

import { Button, Textarea } from '@pintell/ui';
import { ArrowUpIcon, SquareIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type SyntheticEvent, type KeyboardEvent } from 'react';

const MAX_QUESTION = 2000;

export interface ChatComposerProps {
  streaming: boolean;
  onAsk: (question: string) => void;
  onStop: () => void;
  /** Text restored after the vendor stops an answer. */
  initial?: string;
}

/**
 * The question box: Enter sends, Shift+Enter breaks the line, Stop ends the
 * answer being written. It stays open past the allowance: a question the
 * archive already answered is served from the cache at no cost.
 */
export function ChatComposer({ streaming, onAsk, onStop, initial = '' }: ChatComposerProps) {
  const t = useTranslations('webChat.composer');
  const id = useId();
  const [question, setQuestion] = useState(initial);
  const trimmed = question.trim();

  function submit(event?: SyntheticEvent<HTMLFormElement>): void {
    event?.preventDefault();
    if (trimmed === '' || streaming) {
      return;
    }
    onAsk(trimmed);
    setQuestion('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="pb-3">
      <label htmlFor={id} className="sr-only">
        {t('label')}
      </label>
      <div className="bg-background focus-within:border-foreground/40 focus-within:ring-ring/20 flex flex-col rounded-xl border transition-[border-color,box-shadow] duration-150 focus-within:ring-3">
        <Textarea
          id={id}
          value={question}
          onChange={(event) => {
            setQuestion(event.target.value.slice(0, MAX_QUESTION));
          }}
          onKeyDown={onKeyDown}
          placeholder={t('placeholder')}
          rows={2}
          aria-describedby={`${id}-hint`}
          className="max-h-48 min-h-14 resize-none border-0 bg-transparent px-4 pt-3 text-[0.9375rem] shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex items-center justify-between gap-3 px-3 pb-2.5">
          <p
            id={`${id}-hint`}
            className="text-muted-foreground min-w-0 text-[0.6875rem] leading-tight"
          >
            {t('hint', { left: MAX_QUESTION - question.length })}
          </p>
          {streaming ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 max-sm:h-11"
              onClick={onStop}
            >
              <SquareIcon aria-hidden="true" className="fill-current" />
              {t('stop')}
            </Button>
          ) : (
            <Button
              type="submit"
              size="sm"
              className="shrink-0 max-sm:h-11"
              disabled={trimmed === ''}
            >
              <ArrowUpIcon aria-hidden="true" />
              {t('send')}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
