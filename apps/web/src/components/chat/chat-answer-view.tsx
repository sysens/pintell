'use client';

import type {
  ChatClaim,
  ChatSource,
  ChatUnansweredReason,
  RetrievalDegradedReason,
  RetrievalMode,
} from '@pintell/contracts';
import { Alert, AlertDescription } from '@pintell/ui';
import { TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { CiteBadge } from '@/components/citations/cite-badge';
import { DegradedNote } from '@/components/citations/degraded-note';
import { fromChatSource } from '@/lib/citations/docked';

export interface ChatAnswerViewProps {
  claims: readonly ChatClaim[];
  sources: readonly ChatSource[];
  /** The sentence being written, without citations yet; null when none. */
  draft: string | null;
  streaming: boolean;
  unsupportedClaims: number;
  retrieval: RetrievalMode | null;
  degradedReason: RetrievalDegradedReason | null;
  /** Passages returned without sentences (no model to write them); null for a written answer. */
  unanswered: ChatUnansweredReason | null;
}

/**
 * One answer as claims that each carry their own sources. Shared by the live
 * stream and stored messages, so a badge on a month-old answer opens the
 * passage it opened the day it was written, and the rule "no claim without
 * its sources" lives in one place. The unfinished sentence is drawn apart
 * and marked, so a line without citations can never pass for a claim.
 */
export function ChatAnswerView({
  claims,
  sources,
  draft,
  streaming,
  unsupportedClaims,
  retrieval,
  degradedReason,
  unanswered,
}: ChatAnswerViewProps) {
  const t = useTranslations('webChat.answer');
  const byIndex = new Map(sources.map((source) => [source.index, source]));
  return (
    <div className="flex flex-col gap-3 text-[0.9375rem] leading-7">
      <DegradedNote retrieval={retrieval} reason={degradedReason} />
      {unanswered === null ? null : (
        // Said as plainly as a degraded search: the reader must not take the list for an answer.
        <Alert variant="warning" className="text-xs leading-normal">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="text-foreground">{t('unanswered')}</AlertDescription>
        </Alert>
      )}
      {unanswered !== null ? null : claims.length === 0 && draft === null && !streaming ? (
        <p className="text-muted-foreground text-sm">
          {sources.length > 0 ? t('noAnswerButSources') : t('nothingFound')}
        </p>
      ) : (
        <div className="text-foreground flex flex-col gap-2.5">
          {claims.map((claim, index) => (
            <p key={index}>
              {claim.text}
              {claim.sourceIndexes.map((sourceIndex) => {
                const source = byIndex.get(sourceIndex);
                return source === undefined ? null : (
                  <span key={sourceIndex} className="ml-1 inline-block align-baseline">
                    <CiteBadge source={fromChatSource(source)} number={sourceIndex + 1} />
                  </span>
                );
              })}
            </p>
          ))}
          {draft === null ? null : (
            <p className="text-muted-foreground">
              <span className="sr-only">{t('writing')} </span>
              {draft}
              <span
                aria-hidden="true"
                className="bg-foreground/60 ml-0.5 inline-block h-4 w-1.5 animate-pulse align-middle motion-reduce:animate-none"
              />
            </p>
          )}
        </div>
      )}
      {unsupportedClaims > 0 ? (
        <p className="text-muted-foreground text-xs leading-normal">
          {t('dropped', { count: unsupportedClaims })}
        </p>
      ) : null}
      {sources.length > 0 ? (
        <div className="flex flex-col gap-2 pt-1">
          <h4 className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
            {t('sources')}
          </h4>
          <ol className="grid gap-2 sm:grid-cols-2">
            {sources.map((source) => (
              <li
                key={source.index}
                className="bg-card flex items-start gap-2.5 rounded-lg border p-2.5 text-xs leading-normal"
              >
                <CiteBadge source={fromChatSource(source)} number={source.index + 1} />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-foreground line-clamp-1 font-medium">
                    {source.title}
                    {source.page === null ? null : (
                      <span className="text-muted-foreground font-normal">
                        {' '}
                        · {t('page', { page: source.page })}
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground line-clamp-2">{source.snippet}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
