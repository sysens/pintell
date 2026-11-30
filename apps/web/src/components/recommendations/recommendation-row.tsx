import type { RecommendationItem } from '@pintell/contracts';
import { Button, cn } from '@pintell/ui';
import { ArrowRightIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { TenderLedgerRow } from '@/components/tenders/tender-ledger-row';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

import { RecommendationReasons } from './recommendation-reasons';

type Gate = 'pass' | 'fail' | 'unknown';

/** The gate is written out beside it; the square's colour only repeats it. */
const GATE_MARKER: Readonly<Record<Gate, string>> = {
  pass: 'bg-success',
  fail: 'bg-destructive',
  unknown: 'bg-warning',
};

/**
 * The match score as the figure it is, out of 100, with a bar in the electric
 * accent: a score ranks tenders, it does not say "eligible" (that is the gate
 * beside it), so it never borrows the green of a pass.
 */
export function MatchScore({ score }: { score: number }) {
  const t = useTranslations('webRecommendations');
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div className="flex items-center gap-3">
      <p className="flex items-baseline gap-2">
        <span className="label-mono text-muted-foreground">{t('scoreTitle')}</span>
        <span className="text-heading">
          <span aria-hidden="true">
            <span className="text-display text-base tabular-nums">{score}</span>
            <span className="label-mono text-muted-foreground"> / 100</span>
          </span>
          <span className="sr-only">{t('scoreLabel', { score })}</span>
        </span>
      </p>
      <span aria-hidden="true" className="bg-muted h-1 w-16 overflow-hidden">
        <span className="bg-electric block h-full" style={{ width: `${String(clamped)}%` }} />
      </span>
    </div>
  );
}

/**
 * One recommended tender: the ledger row of the tender list, then one line
 * under its title with the match score, the mandatory gate, the top reasons
 * and the way to the compliance check.
 */
export function RecommendationRow({ item }: { item: RecommendationItem }) {
  const t = useTranslations('webRecommendations');
  const gate: Gate =
    item.hardEligibilityPass === null ? 'unknown' : item.hardEligibilityPass ? 'pass' : 'fail';
  return (
    <li className="border-b">
      <TenderLedgerRow tender={item} headingLevel={2} />
      <div className="@container">
        <div className="grid gap-x-6 gap-y-2 pr-4 pb-3.5 pl-[4.5rem] @4xl:grid-cols-[auto_minmax(0,1fr)_auto] @4xl:items-start @4xl:pl-[4.75rem]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <MatchScore score={item.matchScore} />
            <p className="label-mono text-heading inline-flex items-center gap-2">
              <span aria-hidden="true" className={cn('size-2 shrink-0', GATE_MARKER[gate])} />
              {t(`gate.${gate}`)}
            </p>
          </div>
          <div className="min-w-0">
            <RecommendationReasons tenderId={item.id} />
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0 justify-self-start">
            <Link href={routes.tenderTool(item.id, 'compliance')}>
              {t('check')}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </li>
  );
}
