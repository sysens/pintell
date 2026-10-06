'use client';

import type { DecisionCard, TierCounts } from '@pintell/contracts';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

type CountedTier = 'gate' | 'minimum' | 'graded';

/** Tiers in the order they decide: what excludes, what shortlists, what scores. */
const TIERS: readonly { tier: CountedTier; counts: (decision: DecisionCard) => TierCounts }[] = [
  { tier: 'gate', counts: (decision) => decision.gateCriteria },
  { tier: 'minimum', counts: (decision) => decision.minimum },
  { tier: 'graded', counts: (decision) => decision.graded },
];

/**
 * How many of each tier's criteria are met, out of those the tender states,
 * with the rest split into not met and still open. Counts only: the shortlist
 * ranks firms whose profiles are unknown here, so no chance is computed.
 */
export function DecisionCoverage({ decision }: { decision: DecisionCard }) {
  const t = useTranslations('webCompliance.decision.coverage');
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="text-heading border-b pb-2 text-sm font-semibold">
        {t('title')}
      </h3>
      <dl className="flex flex-col divide-y">
        {TIERS.map(({ tier, counts }) => {
          const { satisfied, failed, unknown, total } = counts(decision);
          return (
            <div
              key={tier}
              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2"
            >
              <dt className="text-sm">{t(`tier.${tier}`)}</dt>
              <dd className="flex flex-col items-end text-right">
                {total === 0 ? (
                  <span className="text-muted-foreground text-sm">{t('none')}</span>
                ) : (
                  <>
                    <span className="text-heading text-sm font-semibold tabular-nums">
                      {t('met', { satisfied, total })}
                    </span>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {t('breakdown', { failed, unknown })}
                    </span>
                  </>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
