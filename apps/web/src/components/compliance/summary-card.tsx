'use client';

import type { TenderScopeSummary } from '@pintell/contracts';
import { Badge, Skeleton } from '@pintell/ui';
import { ScrollTextIcon, TriangleAlertIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { useApiErrorMessage } from '@/lib/api/browser';
import { inLocale } from '@/lib/compliance/localized';
import { useScopeSummary } from '@/lib/compliance/queries';
import { formatPercent } from '@/lib/format/numbers';

import { EvidenceQuote } from './evidence-quote';

/** Below this the extraction is flagged for review (technical task §2.4). */
const REVIEW_THRESHOLD = 0.7;

function SummaryBody({ summary }: { summary: TenderScopeSummary }) {
  const t = useTranslations('webCompliance.summary');
  const states = useTranslations('enums.extractionState');
  const locale = useLocale();
  if (summary.state !== 'done') {
    return (
      <p className="text-muted-foreground text-sm">
        {t('notReady', { state: states(summary.state) })}
      </p>
    );
  }
  const confidence = summary.extractionConfidence;
  // An operator's decision settles it; the threshold only speaks for rows never queued.
  const needsReview =
    summary.reviewStatus === 'pending' ||
    (summary.reviewStatus === null && confidence !== null && confidence < REVIEW_THRESHOLD);
  return (
    <div className="flex flex-col gap-4 text-sm">
      {summary.scopeSummary === null ? null : (
        <div className="flex flex-col gap-1">
          <h3 className="text-heading text-sm font-bold">{t('scope')}</h3>
          <p className="whitespace-pre-line">{inLocale(summary.scopeSummary, locale)}</p>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <h3 className="text-heading text-sm font-bold">{t('criteria')}</h3>
        {summary.evaluationCriteria.length === 0 ? (
          <p className="text-muted-foreground">{t('noCriteria')}</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {summary.evaluationCriteria.map((criterion, index) => (
              <li key={index} className="flex flex-col gap-1">
                <p className="flex items-start justify-between gap-3">
                  <span className="font-semibold">{criterion.criterion}</span>
                  <Badge
                    variant={criterion.weightPercent === null ? 'outline' : 'info'}
                    className="shrink-0"
                  >
                    {criterion.weightPercent === null
                      ? t('noWeight')
                      : t('weight', { weight: criterion.weightPercent })}
                  </Badge>
                </p>
                <EvidenceQuote
                  quote={criterion.evidenceQuote}
                  fromDocument={criterion.sourceDocumentId !== null}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-heading text-sm font-bold">{t('documents')}</h3>
        {summary.requiredDocuments.length === 0 ? (
          <p className="text-muted-foreground">{t('noDocuments')}</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {summary.requiredDocuments.map((document, index) => (
              <li key={index} className="flex flex-col gap-1">
                <span className="font-semibold">{document.name}</span>
                <EvidenceQuote
                  quote={document.evidenceQuote}
                  fromDocument={document.sourceDocumentId !== null}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-1 border-t pt-3 text-xs">
        {confidence === null ? null : (
          <p>{t('confidence', { share: formatPercent(confidence, locale) })}</p>
        )}
        {needsReview ? (
          <p className="text-warning-foreground flex items-start gap-1.5">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {t('needsReview')}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Technical task Module 1: what the tender is about, how bids are scored and what they must contain. */
export function SummaryCard({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webCompliance.summary');
  const describe = useApiErrorMessage();
  const summary = useScopeSummary(tenderId);
  return (
    <PanelFrame title={t('title')} icon={<ScrollTextIcon aria-hidden="true" />}>
      {summary.data !== undefined ? (
        <SummaryBody summary={summary.data} />
      ) : summary.error !== null ? (
        <p role="alert" className="text-destructive text-sm">
          {describe(summary.error)}
        </p>
      ) : (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      )}
    </PanelFrame>
  );
}
