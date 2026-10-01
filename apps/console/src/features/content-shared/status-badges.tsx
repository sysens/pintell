'use client';

import type {
  DocumentStage,
  DocumentStatus,
  ExtractionRunStatus,
  ExtractionState,
  Grounding,
  IndexStatus,
  ReviewStatus,
  TenderStage,
} from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { ToneBadge, type Tone } from '@/components/data/tone-badge';

/** Fetch outcome: stored bytes are good, a host that refuses may open later, a refusal is final. */
export const DOCUMENT_STATUS_TONE: Readonly<Record<DocumentStatus, Tone>> = {
  pending: 'neutral',
  awaiting_upload: 'neutral',
  fetched: 'success',
  access_denied: 'warning',
  unreachable: 'warning',
  no_text: 'warning',
  rejected: 'danger',
};

export const DOCUMENT_STAGE_TONE: Readonly<Record<DocumentStage, Tone>> = {
  awaiting_upload: 'neutral',
  queued: 'neutral',
  fetching: 'info',
  parsing: 'info',
  extracting: 'info',
  indexing: 'info',
  ready: 'success',
  failed: 'danger',
};

export const EXTRACTION_RUN_TONE: Readonly<Record<ExtractionRunStatus, Tone>> = {
  running: 'info',
  ok: 'success',
  degraded: 'warning',
  failed: 'danger',
};

export const EXTRACTION_STATE_TONE: Readonly<Record<ExtractionState, Tone>> = {
  none: 'neutral',
  queued: 'neutral',
  running: 'info',
  done: 'success',
  failed: 'danger',
};

/** A quote missing from its source is suspect, not proven wrong: a warning, not a failure. */
export const GROUNDING_TONE: Readonly<Record<Grounding, Tone>> = {
  verified: 'success',
  not_found: 'warning',
  unchecked: 'neutral',
  value_mismatch: 'warning',
};

export const REVIEW_STATUS_TONE: Readonly<Record<ReviewStatus, Tone>> = {
  not_required: 'neutral',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export const INDEX_STATUS_TONE: Readonly<Record<IndexStatus, Tone>> = {
  indexed: 'success',
  empty: 'neutral',
  failed: 'danger',
};

export const STAGE_TONE: Readonly<Record<TenderStage, Tone>> = {
  open: 'success',
  closed: 'neutral',
  awarded: 'info',
  information: 'neutral',
};

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const t = useTranslations('enums.documentStatus');
  return <ToneBadge tone={DOCUMENT_STATUS_TONE[status]}>{t(status)}</ToneBadge>;
}

export function DocumentStageBadge({ stage }: { stage: DocumentStage }) {
  const t = useTranslations('enums.documentStage');
  return <ToneBadge tone={DOCUMENT_STAGE_TONE[stage]}>{t(stage)}</ToneBadge>;
}

export function ExtractionRunBadge({ status }: { status: ExtractionRunStatus }) {
  const t = useTranslations('enums.extractionRunStatus');
  return <ToneBadge tone={EXTRACTION_RUN_TONE[status]}>{t(status)}</ToneBadge>;
}

export function ExtractionStateBadge({ state }: { state: ExtractionState }) {
  const t = useTranslations('enums.extractionState');
  return <ToneBadge tone={EXTRACTION_STATE_TONE[state]}>{t(state)}</ToneBadge>;
}

export function GroundingBadge({ grounding }: { grounding: Grounding }) {
  const t = useTranslations('enums.grounding');
  return <ToneBadge tone={GROUNDING_TONE[grounding]}>{t(grounding)}</ToneBadge>;
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const t = useTranslations('enums.reviewStatus');
  return <ToneBadge tone={REVIEW_STATUS_TONE[status]}>{t(status)}</ToneBadge>;
}

export function IndexStatusBadge({ status }: { status: IndexStatus }) {
  const t = useTranslations('enums.indexStatus');
  return <ToneBadge tone={INDEX_STATUS_TONE[status]}>{t(status)}</ToneBadge>;
}

export function StageBadge({ stage }: { stage: TenderStage }) {
  const t = useTranslations('enums.stage');
  return <ToneBadge tone={STAGE_TONE[stage]}>{t(stage)}</ToneBadge>;
}
