'use client';

import type { Assessment, SimilarityRequestResponse } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { LoaderCircleIcon, SparklesIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';

/**
 * When the assessment is read again after a queued check: the worker answers
 * in seconds to a minute, so once early for a quick answer and once late.
 */
export const SIMILARITY_REFRESH_MS = [20_000, 60_000] as const;

/**
 * Counted criteria open only because someone has to judge whether the firm's
 * projects are the similar work they name: what the AI check can settle.
 */
export function similarityUndecided(groups: Assessment['groups']): number {
  return groups
    .flatMap((group) => group.requirements)
    .filter(
      (requirement) =>
        requirement.standing === 'counted' && requirement.unknownReason === 'similarity_undecided',
    ).length;
}

/**
 * The AI similarity check (M3 §4.3) for the criteria open only because
 * someone has to judge whether the firm's projects are the "similar work"
 * the tender names. The worker answers asynchronously; `onRefresh` (the
 * assessment's reload) runs twice so the answers appear without a manual
 * refresh. A "not similar" answer leaves the criterion open, never failed,
 * and the card says so.
 */
export function SimilarityCheck({
  tenderId,
  count,
  onRefresh,
}: {
  tenderId: string;
  count: number;
  onRefresh: () => void;
}) {
  const t = useTranslations('webCompliance.similarity');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const headingId = useId();
  const [waiting, setWaiting] = useState(false);
  // The timers outlive renders; they call whichever reload the page holds when they fire.
  const refreshRef = useRef(onRefresh);
  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  const request = useMutation({
    mutationFn: () => api.compliance.requestSimilarity(tenderId),
    onSuccess: (response) => {
      setWaiting(response.status === 'queued');
    },
  });

  useEffect(() => {
    if (!waiting) {
      return;
    }
    const refresh = (): void => {
      refreshRef.current();
    };
    const [early, late] = SIMILARITY_REFRESH_MS;
    const first = setTimeout(refresh, early);
    const last = setTimeout(() => {
      refresh();
      setWaiting(false);
    }, late);
    return () => {
      clearTimeout(first);
      clearTimeout(last);
    };
  }, [waiting]);

  const outcome = (response: SimilarityRequestResponse): string => {
    switch (response.status) {
      case 'queued':
        return t('queued', { count: response.criteria });
      case 'nothing_to_judge':
        return t('nothingToJudge');
      case 'limit_reached':
        return t('limitReached');
    }
  };

  // A queued check is not asked again while it runs: each criterion read counts against the day.
  const busy = request.isPending || waiting;
  return (
    <section
      aria-labelledby={headingId}
      className="bg-muted/30 flex flex-col gap-2 rounded-lg border p-3"
    >
      <h3 id={headingId} className="text-heading flex items-center gap-1.5 text-sm font-semibold">
        <SparklesIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
        {t('title')}
      </h3>
      <p className="text-sm">{t('lead', { count })}</p>
      <p className="text-muted-foreground text-xs leading-relaxed">{t('how')}</p>
      <div className="flex flex-col items-start gap-2" aria-live="polite">
        <Button
          variant="outline"
          size="sm"
          className="max-sm:h-11"
          disabled={busy}
          onClick={() => {
            request.mutate();
          }}
        >
          {busy ? (
            <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
          ) : (
            <SparklesIcon aria-hidden="true" />
          )}
          {request.isPending ? t('pending') : t('action')}
        </Button>
        {request.data === undefined ? null : (
          <div className="flex flex-col gap-0.5">
            <p
              className={
                request.data.status === 'limit_reached'
                  ? 'text-warning-foreground text-sm'
                  : 'text-sm'
              }
            >
              {outcome(request.data)}
            </p>
            {/* Counted before a queued check runs, so it is shown only when nothing was queued. */}
            {request.data.status === 'queued' ? null : (
              <p className="text-muted-foreground text-xs tabular-nums">
                {t('remaining', { remaining: request.data.remainingToday })}
              </p>
            )}
          </div>
        )}
        {request.error === null ? null : (
          <p role="alert" className="text-destructive-foreground text-sm">
            {describe(request.error)}
          </p>
        )}
      </div>
    </section>
  );
}
