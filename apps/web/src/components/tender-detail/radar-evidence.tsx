import type { RadarEvidence } from '@pintell/contracts';
import { ExternalLinkIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { highlightParts } from '@/lib/tenders/radar-view';

/** A link out to a source, under its quote. */
export const SOURCE_LINK =
  'text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-1 rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 sm:min-h-0';

/** A source text verbatim, with the words a check turns on marked. */
export function MarkedQuote({
  quote,
  highlights,
  lang,
}: {
  quote: string;
  highlights: readonly string[];
  /** Set when the source's language is known (the Regulations are English). */
  lang?: string;
}) {
  return (
    <blockquote
      lang={lang}
      className="bg-muted/40 text-foreground rounded-r-md border-l-2 py-2 pr-3 pl-3 text-[0.8125rem] leading-relaxed break-words whitespace-pre-line"
    >
      {highlightParts(quote, highlights).map((part, partIndex) =>
        part.marked ? (
          <mark key={partIndex} className="bg-warning/25 text-foreground rounded-sm px-0.5">
            {part.text}
          </mark>
        ) : (
          <span key={partIndex}>{part.text}</span>
        ),
      )}
    </blockquote>
  );
}

/**
 * The source text behind a radar finding, verbatim, with the words the check
 * turned on marked, and where it came from. Quotes are never translated.
 */
export function RadarEvidenceList({ items }: { items: readonly RadarEvidence[] }) {
  const t = useTranslations('webTenders.radar');
  const enums = useTranslations('enums');
  return (
    <ul className="flex flex-col gap-3 pt-2">
      {items.map((item, index) => (
        <li key={`${item.kind}-${String(index)}`}>
          <figure className="flex flex-col gap-1">
            <MarkedQuote quote={item.quote} highlights={item.highlights} />
            <figcaption className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span>
                {[
                  enums(`radarEvidenceKind.${item.kind}`),
                  item.noticeId,
                  item.locator,
                  item.page === null ? null : t('page', { page: item.page }),
                ]
                  .filter((part): part is string => part !== null && part !== '')
                  .join(' · ')}
              </span>
              {item.url === null ? null : (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={SOURCE_LINK}
                >
                  {t('openSource')}
                  <ExternalLinkIcon aria-hidden="true" className="size-3" />
                </a>
              )}
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
