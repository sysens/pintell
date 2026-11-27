'use client';

import type { EvidenceCheck as CheckState, EvidenceRequestResponse } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { useMutation } from '@tanstack/react-query';
import { LoaderCircleIcon, SparklesIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useRouter } from '@/i18n/navigation';
import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';

import { SearchRefresh } from './search-refresh';

/**
 * The evidence check of one position's candidates: a model reads each profile
 * shown and quotes what it says of every requirement. Asked for here, read by
 * the worker; while the search says a check is under way the page is read
 * again every few seconds, and the evidence appears on the candidates as it
 * lands. It is paid from the organization's AI allowance, which the text
 * beside the button says before anyone clicks.
 */
export function EvidenceCheck({
  searchId,
  positionId,
  check,
  unchecked,
}: {
  searchId: string;
  positionId: string;
  check: CheckState;
  /** The candidates shown that no check has read. */
  unchecked: number;
}) {
  const t = useTranslations('webExperts.search.evidence');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const router = useRouter();
  const request = useMutation({
    mutationFn: () => api.organization.expertSearches.checkEvidence(searchId, positionId),
    onSuccess: () => {
      // The page reads the search again: it now says a check is under way.
      router.refresh();
    },
  });
  const running = check.state === 'running';

  const answer = (response: EvidenceRequestResponse): string | null => {
    switch (response.status) {
      case 'queued':
        return null;
      case 'nothing_to_check':
        return t('nothingToCheck');
      case 'limit_reached':
        return t('limitReached');
    }
  };
  const said = request.data === undefined ? null : answer(request.data);

  if (unchecked === 0 && !running) {
    return <p className="text-muted-foreground text-xs">{t('allChecked')}</p>;
  }
  return (
    <div className="bg-muted/30 flex flex-col gap-2 rounded-md border p-3" aria-live="polite">
      {running ? <SearchRefresh /> : null}
      <p className="text-muted-foreground text-xs leading-relaxed">{t('how')}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          variant="outline"
          size="sm"
          className="max-sm:h-11"
          disabled={request.isPending || running}
          onClick={() => {
            request.mutate();
          }}
        >
          {request.isPending || running ? (
            <LoaderCircleIcon aria-hidden="true" className="animate-spin" />
          ) : (
            <SparklesIcon aria-hidden="true" />
          )}
          {running ? t('running') : t('start', { count: unchecked })}
        </Button>
        {said === null || running ? null : <p className="text-sm">{said}</p>}
        {check.state === 'failed' && request.data === undefined ? (
          <p className="text-warning-foreground text-sm">
            {t(check.failureCode === 'quota_exhausted' ? 'failed.quota' : 'failed.other')}
          </p>
        ) : null}
      </div>
      {request.error === null ? null : (
        <p role="alert" className="text-destructive-foreground text-sm">
          {describe(request.error)}
        </p>
      )}
    </div>
  );
}
