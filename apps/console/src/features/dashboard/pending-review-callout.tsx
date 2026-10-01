'use client';

import { Alert, AlertAction, AlertDescription, AlertTitle, Button } from '@pintell/ui';
import { ArrowRightIcon, ClockIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

/**
 * The dashboard's one call to action: organizations waiting for an operator decision.
 * Shown only to operators who can review them, and only while any wait.
 */
export function PendingReviewCallout({
  pending,
  canReview,
}: {
  pending: number;
  canReview: boolean;
}) {
  const t = useTranslations('consoleDashboard.organizations');
  if (!canReview || pending === 0) {
    return null;
  }
  return (
    <Alert variant="warning" className="px-4 py-3">
      <ClockIcon aria-hidden="true" />
      <AlertTitle className="text-heading font-semibold">
        {t('pendingCta', { count: pending })}
      </AlertTitle>
      <AlertDescription>{t('pendingCtaBody')}</AlertDescription>
      <AlertAction>
        <Button asChild size="sm">
          <Link href="/organizations?status=pending">
            {t('review')}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
      </AlertAction>
    </Alert>
  );
}
