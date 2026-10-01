'use client';

import type { Assessment } from '@pintell/contracts';
import { Alert, AlertDescription, AlertTitle, type AlertVariant } from '@pintell/ui';
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  FileSearchIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { HardGateLine } from './hard-gate-line';

const ICONS: Record<Assessment['status'], LucideIcon> = {
  unrated: FileSearchIcon,
  blocked: CircleAlertIcon,
  incomplete: CircleHelpIcon,
  eligible: CircleCheckIcon,
};

const VARIANTS: Record<Assessment['status'], AlertVariant> = {
  unrated: 'default',
  blocked: 'destructive',
  incomplete: 'warning',
  eligible: 'success',
};

/**
 * The verdict, read in the order the contract prescribes: `status` first
 * (`unrated` makes no claim at all), then the mandatory gate, whose null
 * ("a mandatory requirement is still unknown") is never shown as a failure.
 */
export function StatusBanner({ assessment }: { assessment: Assessment }) {
  const t = useTranslations('webCompliance.status');
  const { status, counts } = assessment;
  const Icon = ICONS[status];
  return (
    <Alert variant={VARIANTS[status]} aria-live="polite">
      <Icon aria-hidden="true" />
      <AlertTitle>{t(`${status}.title`)}</AlertTitle>
      <AlertDescription className="flex flex-col gap-1.5">
        <p>
          {status === 'blocked'
            ? t('blocked.body', { count: counts.blockers })
            : status === 'incomplete'
              ? t('incomplete.body', { count: counts.unknown })
              : t(`${status}.body`)}
        </p>
        {status === 'unrated' ? null : <HardGateLine pass={assessment.hardEligibilityPass} />}
        {status === 'unrated' ? null : (
          <p className="text-xs">
            {t('counts', {
              satisfied: counts.satisfied,
              failed: counts.failed,
              unknown: counts.unknown,
              total: counts.total,
            })}
          </p>
        )}
        {counts.notApplicable + counts.awaitingReview > 0 ? (
          <p className="text-xs">
            {t('notCounted', {
              notApplicable: counts.notApplicable,
              awaitingReview: counts.awaitingReview,
            })}
          </p>
        ) : null}
        {assessment.selfDeclared ? (
          <p className="text-xs font-medium">{t('selfDeclared', { count: counts.selfDeclared })}</p>
        ) : null}
        {counts.conflicts > 0 ? (
          <p className="text-xs font-medium">{t('conflicts', { count: counts.conflicts })}</p>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
