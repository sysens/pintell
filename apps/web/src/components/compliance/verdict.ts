import type { Verdict } from '@pintell/contracts';
import type { BadgeVariant } from '@pintell/ui';
import { CircleCheckIcon, CircleHelpIcon, CircleXIcon, type LucideIcon } from 'lucide-react';

export interface VerdictStyle {
  icon: LucideIcon;
  badge: BadgeVariant;
  /** Icon colour on a card. */
  text: string;
  /** The card's leading edge. */
  edge: string;
}

/**
 * One look per verdict, used by the requirement cards, the group tallies and
 * the trace: an icon and a word always travel with the colour.
 */
export const VERDICT_STYLES: Readonly<Record<Verdict, VerdictStyle>> = {
  satisfied: {
    icon: CircleCheckIcon,
    badge: 'success-light',
    text: 'text-success-foreground',
    edge: 'before:bg-success',
  },
  failed: {
    icon: CircleXIcon,
    badge: 'destructive-light',
    text: 'text-destructive-foreground',
    edge: 'before:bg-destructive',
  },
  unknown: {
    icon: CircleHelpIcon,
    badge: 'warning-light',
    text: 'text-warning-foreground',
    edge: 'before:bg-warning',
  },
};

/** Tallies in reading order: met, not met, open. */
export const TALLY_ORDER: readonly Verdict[] = ['satisfied', 'failed', 'unknown'];

/** How many requirements carry each verdict. */
export function tallyVerdicts(
  requirements: readonly { verdict: Verdict }[],
): Record<Verdict, number> {
  const counts: Record<Verdict, number> = { satisfied: 0, failed: 0, unknown: 0 };
  for (const requirement of requirements) {
    counts[requirement.verdict] += 1;
  }
  return counts;
}
