'use client';

import type { ExtractionLayer, Grounding, ReviewStatus } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { TriangleAlertIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ToneBadge, type Tone } from '@/components/data/tone-badge';
import type { Formatters } from '@/lib/format/use-format';

/** Below this confidence the API files a requirement in the review queue. */
export const LOW_CONFIDENCE = 0.7;

const GROUNDING_TONE: Readonly<Record<Grounding, Tone>> = {
  verified: 'success',
  not_found: 'danger',
  unchecked: 'warning',
  value_mismatch: 'danger',
};

const REVIEW_TONE: Readonly<Record<ReviewStatus, Tone>> = {
  not_required: 'neutral',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

/** Whether the quote was found verbatim in its source; `not_found` is the hallucination signal. */
export function GroundingBadge({ grounding }: { grounding: Grounding }) {
  const t = useTranslations('enums.grounding');
  return <ToneBadge tone={GROUNDING_TONE[grounding]}>{t(grounding)}</ToneBadge>;
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const t = useTranslations('enums.reviewStatus');
  return <ToneBadge tone={REVIEW_TONE[status]}>{t(status)}</ToneBadge>;
}

/** The layer code operators talk about (L1–L3) over what it means. */
export function LayerValue({ layer }: { layer: ExtractionLayer }) {
  const t = useTranslations('enums.extractionLayer');
  return (
    <span className="flex min-w-28 flex-col">
      <span className="font-mono text-xs font-semibold">{layer}</span>
      <span className="text-muted-foreground text-xs">{t(layer)}</span>
    </span>
  );
}

/** A 0–1 confidence as a percentage; a low value is marked by an icon and text, not colour alone. */
export function ConfidenceValue({ value, format }: { value: number; format: Formatters }) {
  const t = useTranslations('consoleReview.shared');
  const tValue = useTranslations('consoleLayout.value');
  const low = value < LOW_CONFIDENCE;
  return (
    <span
      className={cn(
        'inline-flex items-center justify-end gap-1 whitespace-nowrap tabular-nums',
        low && 'text-destructive font-semibold',
      )}
    >
      {low ? <TriangleAlertIcon aria-hidden="true" className="size-3.5" /> : null}
      {tValue('percent', { value: format.number(Math.round(value * 100)) })}
      {low ? <span className="sr-only">{t('lowConfidence')}</span> : null}
    </span>
  );
}
