'use client';

import { ArrowUpRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

const ARCHIVE = ['first', 'second', 'third'] as const;
/** A tender thread also asks about its risk signals: the chat's radar record answers that. */
const TENDER = [...ARCHIVE, 'radar'] as const;

/**
 * Example questions on an empty thread (legacy ChatPage starters): about the
 * tender when the thread is scoped to one, about the archive otherwise.
 * Choosing one asks it, exactly as if it had been typed.
 */
export function StarterQuestions({
  scoped,
  onAsk,
}: {
  scoped: boolean;
  onAsk: (question: string) => void;
}) {
  const t = useTranslations('webChat.starters');
  const questions = scoped
    ? TENDER.map((key) => ({ key, question: t(`tender.${key}`) }))
    : ARCHIVE.map((key) => ({ key, question: t(`archive.${key}`) }));
  return (
    <div className="flex w-full flex-col gap-2.5">
      <p className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
        {t('title')}
      </p>
      <ul className={scoped ? 'grid gap-2 @2xl:grid-cols-2' : 'grid gap-2 @2xl:grid-cols-3'}>
        {questions.map(({ key, question }) => {
          return (
            <li key={key} className="flex">
              <button
                type="button"
                onClick={() => {
                  onAsk(question);
                }}
                className="group bg-card hover:border-border-strong hover:bg-muted/40 focus-visible:ring-ring flex w-full items-start justify-between gap-3 rounded-lg border p-3.5 text-left text-sm leading-snug transition-colors duration-150 outline-none focus-visible:ring-2"
              >
                <span className="text-foreground">{question}</span>
                <ArrowUpRightIcon
                  aria-hidden="true"
                  className="text-muted-foreground group-hover:text-foreground mt-0.5 size-4 shrink-0"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
