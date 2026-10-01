'use client';

import type { OrganizationStatus, PartitionStatus, SyncRunStatus } from '@pintell/contracts';
import { useTranslations } from 'next-intl';

import { ToneBadge, type Tone } from './tone-badge';

export const SYNC_RUN_TONE: Readonly<Record<SyncRunStatus, Tone>> = {
  running: 'info',
  success: 'success',
  partial: 'warning',
  failed: 'danger',
};

export const PARTITION_TONE: Readonly<Record<PartitionStatus, Tone>> = {
  pending: 'neutral',
  running: 'info',
  completed: 'success',
  subdivided: 'neutral',
  failed: 'danger',
  skipped: 'neutral',
};

export const ORGANIZATION_TONE: Readonly<Record<OrganizationStatus, Tone>> = {
  pending: 'warning',
  confirmed: 'success',
  rejected: 'danger',
};

export function SyncRunStatusBadge({ status }: { status: SyncRunStatus }) {
  const t = useTranslations('enums.syncRunStatus');
  return <ToneBadge tone={SYNC_RUN_TONE[status]}>{t(status)}</ToneBadge>;
}

export function PartitionStatusBadge({ status }: { status: PartitionStatus }) {
  const t = useTranslations('enums.partitionStatus');
  return <ToneBadge tone={PARTITION_TONE[status]}>{t(status)}</ToneBadge>;
}

export function OrganizationStatusBadge({ status }: { status: OrganizationStatus }) {
  const t = useTranslations('enums.organizationStatus');
  return <ToneBadge tone={ORGANIZATION_TONE[status]}>{t(status)}</ToneBadge>;
}
