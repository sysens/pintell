'use client';

import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

/** Longer quotes are clamped to four lines until expanded. */
const CLAMP_FROM = 220;

/**
 * The verbatim source text a requirement was read from. Never translated (`translate="no"`
 * keeps browser translation away too): auditing means comparing this exact text with the
 * requirement, so it must stay as the source wrote it.
 */
export function EvidenceQuote({ quote, clamp = true }: { quote: string; clamp?: boolean }) {
  const t = useTranslations('consoleReview.shared');
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  if (quote.trim() === '') {
    return <span className="text-muted-foreground text-xs">{t('noQuote')}</span>;
  }
  const long = clamp && quote.length > CLAMP_FROM;
  return (
    <div className="flex max-w-md min-w-56 flex-col items-start gap-1">
      <blockquote
        id={id}
        translate="no"
        className={cn(
          'border-border border-l-2 pl-2 text-xs leading-relaxed break-words whitespace-pre-wrap',
          long && !expanded && 'line-clamp-4',
        )}
      >
        {quote}
      </blockquote>
      {long ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((value) => !value);
          }}
          className="text-foreground focus-visible:ring-ring rounded-sm text-xs font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2"
        >
          {expanded ? t('quoteLess') : t('quoteMore')}
        </button>
      ) : null}
    </div>
  );
}
