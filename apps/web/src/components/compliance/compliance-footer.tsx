'use client';

import type { Assessment } from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';

import { formatPercent } from '@/lib/format/numbers';

/**
 * What the check covered and what it does not claim (legacy footer): the
 * share of criteria that reached a definite verdict, and the disclaimer that
 * the procuring entity, not this page, decides eligibility.
 */
export function ComplianceFooter({ assessment }: { assessment: Assessment }) {
  const t = useTranslations('webCompliance.footer');
  const locale = useLocale();
  return (
    <footer className="text-muted-foreground flex flex-col gap-1 border-t pt-3 text-xs">
      <p>{t('coverage', { share: formatPercent(assessment.coverage, locale) })}</p>
      <p>{t('disclaimer')}</p>
    </footer>
  );
}
