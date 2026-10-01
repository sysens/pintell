'use client';

import { cn } from '@pintell/ui';
import { CheckIcon, LoaderCircleIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useRef, type KeyboardEvent } from 'react';

import type { Answer } from '@/lib/compliance/declaration-sync';

const OPTIONS: readonly { answer: Answer; key: 'yes' | 'no' | 'unset' }[] = [
  { answer: 'yes', key: 'yes' },
  { answer: 'no', key: 'no' },
  { answer: null, key: 'unset' },
];

export interface DeclarationControlProps {
  value: Answer;
  saving: boolean;
  /** The verdict currently comes from this answer rather than from the profile. */
  decidedByAnswer: boolean;
  onChange: (answer: Answer) => void;
}

/**
 * The vendor's own answer to one criterion: yes, no, or not answered — three
 * states, so a radio group (arrow keys move and select, as in any native
 * group). "Not answered" is a real choice that withdraws an answer; it is
 * never shown as "no". The position follows the latest press at once; the
 * reconciliation with the server lives in `DeclarationSync`.
 */
export function DeclarationControl({
  value,
  saving,
  decidedByAnswer,
  onChange,
}: DeclarationControlProps) {
  const t = useTranslations('webCompliance.declare');
  const labelId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = OPTIONS.findIndex((option) => option.answer === value);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const next = (selected + step + OPTIONS.length) % OPTIONS.length;
    const option = OPTIONS[next];
    if (option !== undefined) {
      onChange(option.answer);
      buttons.current[next]?.focus();
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span id={labelId} className="text-xs font-semibold">
          {t('question')}
        </span>
        <div
          role="radiogroup"
          aria-labelledby={labelId}
          onKeyDown={onKeyDown}
          className="bg-muted inline-flex rounded-lg p-0.5"
        >
          {OPTIONS.map((option, index) => {
            const checked = index === selected;
            return (
              <button
                key={option.key}
                ref={(element) => {
                  buttons.current[index] = element;
                }}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked ? 0 : -1}
                onClick={() => {
                  if (!checked) {
                    onChange(option.answer);
                  }
                }}
                className={cn(
                  'focus-visible:ring-ring inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors duration-150 outline-none focus-visible:ring-2 max-sm:min-h-11 max-sm:px-3.5',
                  checked
                    ? option.key === 'yes'
                      ? 'bg-background text-success-foreground ring-success/40 shadow-xs ring-1'
                      : option.key === 'no'
                        ? 'bg-background text-destructive-foreground ring-destructive/40 shadow-xs ring-1'
                        : 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {checked && option.key === 'yes' ? (
                  <CheckIcon aria-hidden="true" className="size-3.5" />
                ) : null}
                {checked && option.key === 'no' ? (
                  <XIcon aria-hidden="true" className="size-3.5" />
                ) : null}
                {t(option.key)}
              </button>
            );
          })}
        </div>
        <span role="status" className="text-muted-foreground flex items-center gap-1 text-xs">
          {saving ? (
            <>
              <LoaderCircleIcon aria-hidden="true" className="size-3 animate-spin" />
              {t('saving')}
            </>
          ) : null}
        </span>
      </div>
      {decidedByAnswer ? (
        <p className="text-muted-foreground text-xs">{t('decidedByAnswer')}</p>
      ) : null}
    </div>
  );
}
