import type { RecommendationItem } from '@pintell/contracts';
import { Badge, Button, Frame, FrameFooter, type BadgeVariant } from '@pintell/ui';
import {
  ArrowRightIcon,
  CircleCheckIcon,
  CircleHelpIcon,
  CircleXIcon,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { TenderRow } from '@/components/tenders/tender-row';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

import { RecommendationReasons } from './recommendation-reasons';

type Gate = 'pass' | 'fail' | 'unknown';

/** The gate is written out on the badge; icon and tone only repeat it. */
const GATE: Readonly<Record<Gate, { variant: BadgeVariant; icon: LucideIcon }>> = {
  pass: { variant: 'success-light', icon: CircleCheckIcon },
  fail: { variant: 'destructive-light', icon: CircleXIcon },
  unknown: { variant: 'warning-light', icon: CircleHelpIcon },
};

/**
 * The match score as the figure it is, out of 100, with a bar in the neutral
 * action hue: a score ranks tenders, it does not say "eligible" (that is the
 * gate beside it), so it never borrows the green of a pass.
 */
export function MatchScore({ score }: { score: number }) {
  const t = useTranslations('webRecommendations');
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div className="flex items-center gap-3">
      <p className="flex flex-col leading-none">
        <span className="text-muted-foreground text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
          {t('scoreTitle')}
        </span>
        <span className="text-heading mt-1 text-xl font-semibold tabular-nums">
          <span aria-hidden="true">
            {score}
            <span className="text-muted-foreground text-xs font-medium"> / 100</span>
          </span>
          <span className="sr-only">{t('scoreLabel', { score })}</span>
        </span>
      </p>
      <span aria-hidden="true" className="bg-muted h-1.5 w-20 overflow-hidden rounded-full">
        <span
          className="bg-primary block h-full rounded-full"
          style={{ width: `${String(clamped)}%` }}
        />
      </span>
    </div>
  );
}

/** One recommended tender: the list row, its match score, the mandatory gate and the top reasons. */
export function RecommendationRow({ item }: { item: RecommendationItem }) {
  const t = useTranslations('webRecommendations');
  const gate: Gate =
    item.hardEligibilityPass === null ? 'unknown' : item.hardEligibilityPass ? 'pass' : 'fail';
  const { variant, icon: GateIcon } = GATE[gate];
  return (
    <li>
      <Frame spacing="sm" className="gap-0">
        <TenderRow tender={item} headingLevel={2} />
        <FrameFooter className="gap-3 px-3 pt-3 pb-2 lg:flex-row lg:items-start lg:gap-6">
          <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 lg:w-80">
            <MatchScore score={item.matchScore} />
            <Badge variant={variant} size="lg">
              <GateIcon aria-hidden="true" />
              {t(`gate.${gate}`)}
            </Badge>
          </div>
          <div className="min-w-0 flex-1">
            <RecommendationReasons tenderId={item.id} />
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0 self-start">
            <Link href={routes.tenderTool(item.id, 'compliance')}>
              {t('check')}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        </FrameFooter>
      </Frame>
    </li>
  );
}
