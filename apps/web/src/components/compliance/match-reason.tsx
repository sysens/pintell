'use client';

import type { MatchReason } from '@pintell/contracts';
import { INTL_LOCALE_TAGS } from '@pintell/i18n';
import { cn } from '@pintell/ui';
import { CircleCheckIcon, CircleMinusIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { isAdverseReason, reasonDetail, type ReasonDetail } from '@/lib/compliance/match-reasons';

function useDetailText(): (detail: ReasonDetail) => string {
  const t = useTranslations('webCompliance.match.detail');
  const enums = useTranslations('enums');
  const locale = useLocale();
  const number = new Intl.NumberFormat(INTL_LOCALE_TAGS[locale], { maximumFractionDigits: 2 });
  return (detail) => {
    switch (detail.kind) {
      case 'contracts':
        return t('contracts', { count: detail.count, target: detail.target });
      case 'years':
        return t('years', { years: detail.years, target: detail.target });
      case 'turnover':
        return t('turnover', {
          ratio: number.format(detail.ratio),
          target: number.format(detail.target),
        });
      case 'currency':
        return t('currency', { from: detail.from, to: detail.to });
      case 'country':
        return t('country', { country: detail.country });
      case 'region':
        return t('region', { region: detail.region });
      case 'category':
        return t('category', { category: enums(`category.${detail.category}`) });
    }
  };
}

/** One reason behind a match score: its translated label and, when the parameters carry it, the figures. */
export function MatchReasonLine({
  reason,
  compact = false,
}: {
  reason: MatchReason;
  compact?: boolean;
}) {
  const enums = useTranslations('enums.matchReason');
  const detailText = useDetailText();
  const detail = reasonDetail(reason);
  const adverse = isAdverseReason(reason.code);
  const Icon = adverse ? CircleMinusIcon : CircleCheckIcon;
  return (
    <li className={cn('flex items-start gap-2', compact ? 'text-xs' : 'text-sm')}>
      <Icon
        aria-hidden="true"
        className={cn(
          'mt-0.5 size-3.5 shrink-0',
          adverse ? 'text-warning-foreground' : 'text-success-foreground',
        )}
      />
      <span className="min-w-0">
        <span className="text-foreground">{enums(reason.code)}</span>
        {detail === null ? null : (
          <span className="text-muted-foreground block text-xs">{detailText(detail)}</span>
        )}
      </span>
    </li>
  );
}
