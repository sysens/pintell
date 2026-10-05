'use client';

import { isApiRequestError } from '@pintell/api-client';
import type { TenderAnalysis } from '@pintell/contracts';
import { Button, Card, CardContent } from '@pintell/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LoaderCircleIcon, RotateCwIcon, ScanSearchIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';

import { useApiClient, useApiErrorMessage } from '@/lib/api/browser';
import { isAnalysing, tenderKeys, useAnalysis } from '@/lib/compliance/queries';

/**
 * The on-request analysis of a tender: the button that asks for it, its
 * progress while the notice and documents are read, and today's allowance.
 * Hidden once the analysis is done; the requirements below then load.
 */
export function AnalysisCard({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webCompliance.analysis');
  const describe = useApiErrorMessage();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const analysis = useAnalysis(tenderId);
  const state = analysis.data?.state;
  const previous = useRef(state);

  // A read that just finished: everything on the page was computed without it.
  useEffect(() => {
    if (isAnalysing(previous.current) && state === 'done') {
      void queryClient.invalidateQueries({ queryKey: tenderKeys.all(tenderId) });
    }
    previous.current = state;
  }, [queryClient, state, tenderId]);

  const request = useMutation({
    mutationFn: () => api.compliance.requestAnalysis(tenderId),
    onSuccess: (response) => {
      queryClient.setQueryData<TenderAnalysis>(tenderKeys.analysis(tenderId), response);
      if (response.state === 'done') {
        void queryClient.invalidateQueries({ queryKey: tenderKeys.all(tenderId) });
      }
    },
  });

  const data = analysis.data;
  if (data === undefined || data.state === 'done') {
    return null;
  }
  const limit = data.quota.limit;
  const busy = isAnalysing(data.state) || request.isPending;
  const failed = data.state === 'failed';
  const remaining = Math.max(0, limit - data.quota.used);

  function errorText(error: Error): string {
    if (!isApiRequestError(error)) {
      return describe(error);
    }
    if (error.code === 'quota_exhausted') {
      return t('quotaExhausted', { limit });
    }
    return error.code === 'conflict' || error.code === 'feature_disabled'
      ? t('closed')
      : describe(error);
  }

  return (
    <Card aria-live="polite" aria-busy={busy}>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
            {busy ? (
              <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <ScanSearchIcon aria-hidden="true" className="size-4" />
            )}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-semibold">
              {busy ? t('runningTitle') : failed ? t('failedTitle') : t('title')}
            </p>
            <p className="text-muted-foreground text-sm">
              {busy ? t('runningBody') : failed ? t('failedBody') : t('body')}
            </p>
            {request.error === null ? null : (
              <p role="alert" className="text-destructive text-sm">
                {errorText(request.error)}
              </p>
            )}
            <p className="text-muted-foreground text-xs tabular-nums">
              {data.available ? t('quota', { remaining, limit }) : t('closed')}
            </p>
          </div>
        </div>
        {busy || !data.available ? null : (
          <Button
            className="shrink-0 max-sm:h-11"
            onClick={() => {
              request.mutate();
            }}
          >
            {failed ? <RotateCwIcon aria-hidden="true" /> : <ScanSearchIcon aria-hidden="true" />}
            {failed ? t('retry') : t('action')}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
