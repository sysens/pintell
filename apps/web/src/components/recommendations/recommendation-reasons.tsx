'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { MatchReasonLine } from '@/components/compliance/match-reason';
import { useApiClient } from '@/lib/api/browser';
import { tenderKeys } from '@/lib/compliance/queries';
import { useNearViewport } from '@/lib/dom/viewport';

const TOP_REASONS = 3;

/**
 * The most decisive reasons behind one recommendation. Loaded only when the
 * row comes near the screen: a page of twenty rows does not fire twenty
 * requests for reasons nobody scrolls to.
 */
export function RecommendationReasons({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webRecommendations');
  const api = useApiClient();
  const holder = useRef<HTMLDivElement | null>(null);
  const near = useNearViewport(holder, '200px 0px');
  const match = useQuery({
    queryKey: tenderKeys.match(tenderId),
    queryFn: ({ signal }) => api.compliance.match(tenderId, { signal }),
    enabled: near,
  });
  return (
    <div ref={holder} className="min-h-6">
      {match.data === undefined ? (
        <p className="text-muted-foreground text-xs">
          {match.error === null ? t('reasonsLoading') : t('reasonsFailed')}
        </p>
      ) : match.data.explanation.length === 0 ? null : (
        <ul aria-label={t('reasons')} className="flex flex-col gap-1">
          {match.data.explanation.slice(0, TOP_REASONS).map((reason, index) => (
            <MatchReasonLine key={`${reason.code}-${String(index)}`} reason={reason} compact />
          ))}
        </ul>
      )}
    </div>
  );
}
