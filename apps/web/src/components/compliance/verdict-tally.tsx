'use client';

import type { Verdict } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { TALLY_ORDER, VERDICT_STYLES } from './verdict';

/**
 * Verdict counts as icons with numbers (✓ 4 ✗ 1 ? 2), for a section header.
 * The icons are decoration: a screen reader hears the counts as a sentence.
 * Empty verdicts are left out so the eye goes to what is there.
 */
export function VerdictTally({
  counts,
  className,
}: {
  counts: Readonly<Record<Verdict, number>>;
  className?: string;
}) {
  const layout = useTranslations('webCompliance.layout');
  return (
    <p className={cn('flex items-center gap-2.5 text-xs font-semibold tabular-nums', className)}>
      <span className="sr-only">
        {layout('groupCounts', {
          satisfied: counts.satisfied,
          failed: counts.failed,
          unknown: counts.unknown,
        })}
      </span>
      {TALLY_ORDER.filter((verdict) => counts[verdict] > 0).map((verdict) => {
        const style = VERDICT_STYLES[verdict];
        return (
          <span
            key={verdict}
            aria-hidden="true"
            className={`inline-flex items-center gap-1 ${style.text}`}
          >
            <style.icon className="size-3.5" />
            {counts[verdict]}
          </span>
        );
      })}
    </p>
  );
}
