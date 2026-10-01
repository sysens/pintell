'use client';

import { Button, cn } from '@pintell/ui';
import { FileTextIcon, QuoteIcon, ScanSearchIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

export interface EvidenceQuoteProps {
  /** Verbatim source text, never translated. */
  quote: string;
  /** False when the quote comes from the notice body. */
  fromDocument: boolean;
  /** Opens the source pane at this quote; omitted where there is nothing to locate. */
  onShow?: () => void;
  /** The source pane currently shows this quote. */
  showing?: boolean;
  className?: string;
}

/** The sentence a reading was taken from, and where it came from — the warrant of every claim. */
export function EvidenceQuote({
  quote,
  fromDocument,
  onShow,
  showing = false,
  className,
}: EvidenceQuoteProps) {
  const t = useTranslations('webCompliance.evidence');
  return (
    <figure className={cn('flex flex-col gap-1', className)}>
      <blockquote className="border-sky bg-muted/40 text-foreground relative rounded-r-md border-l-2 py-2 pr-3 pl-8 text-[0.8125rem] leading-relaxed">
        <QuoteIcon aria-hidden="true" className="text-sky absolute top-2.5 left-2.5 size-3.5" />
        {quote}
      </blockquote>
      <figcaption className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="flex items-center gap-1">
          <FileTextIcon aria-hidden="true" className="size-3" />
          {fromDocument ? t('fromDocument') : t('fromNotice')}
        </span>
        {onShow === undefined ? null : (
          <Button
            variant="link"
            size="sm"
            className="h-auto gap-1 p-0 text-xs max-sm:min-h-11"
            aria-pressed={showing}
            onClick={onShow}
          >
            <ScanSearchIcon aria-hidden="true" className="size-3.5" />
            {showing ? t('showing') : t('show')}
          </Button>
        )}
      </figcaption>
    </figure>
  );
}
