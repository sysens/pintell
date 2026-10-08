'use client';

import { MATCH_DIMENSIONS, type MatchReason, type MatchScore } from '@pintell/contracts';
import { Skeleton } from '@pintell/ui';
import { TargetIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { useApiErrorMessage } from '@/lib/api/browser';
import { distinctReasons } from '@/lib/compliance/match-reasons';
import { useMatchScore } from '@/lib/compliance/queries';
import { formatPercent } from '@/lib/format/numbers';

import { HardGateLine } from './hard-gate-line';
import { MatchReasonLine } from './match-reason';

/** Below this share of measured weight the score is labelled tentative. */
const LOW_COVERAGE = 0.5;

interface DimensionRowProps {
  label: string;
  score: number | null;
  reasons: readonly MatchReason[];
  notMeasured: string;
}

function DimensionRow({ label, score, reasons, notMeasured }: DimensionRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold">{label}</span>
        <span className={score === null ? 'text-muted-foreground italic' : 'tabular-nums'}>
          {score === null ? notMeasured : `${String(score)} / 100`}
        </span>
      </div>
      <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden="true">
        {score === null ? null : (
          <div className="bg-sky h-full" style={{ width: `${String(score)}%` }} />
        )}
      </div>
      {reasons.length > 0 ? (
        <ul className="flex flex-col gap-1 pt-0.5">
          {distinctReasons(reasons).map((reason, index) => (
            <MatchReasonLine key={`${reason.code}-${String(index)}`} reason={reason} compact />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function MatchBody({ match }: { match: MatchScore }) {
  const t = useTranslations('webCompliance.match');
  const dimensions = useTranslations('enums.matchDimension');
  const locale = useLocale();
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-baseline gap-2">
        <strong className="text-heading text-3xl tabular-nums">{match.score}</strong>
        <span className="text-muted-foreground text-sm">/ 100</span>
      </p>
      <p className="text-xs">
        {t('coverage', { share: formatPercent(match.coverage, locale) })}
        {match.coverage < LOW_COVERAGE ? (
          <span className="text-warning-foreground block">{t('lowCoverage')}</span>
        ) : null}
      </p>
      <HardGateLine pass={match.hardEligibilityPass} className="text-xs" />
      <div className="flex flex-col gap-2.5 border-t pt-3">
        {MATCH_DIMENSIONS.map((dimension) => (
          <DimensionRow
            key={dimension}
            label={dimensions(dimension)}
            score={match.breakdown[dimension].score}
            reasons={match.breakdown[dimension].reasons}
            notMeasured={t('notMeasured')}
          />
        ))}
      </div>
      {match.explanation.length > 0 ? (
        <div className="flex flex-col gap-1.5 border-t pt-3">
          <h3 className="text-heading text-xs font-bold">{t('reasons')}</h3>
          <ul className="flex flex-col gap-1.5">
            {distinctReasons(match.explanation).map((reason, index) => (
              <MatchReasonLine key={`${reason.code}-${String(index)}`} reason={reason} compact />
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/** Technical task Module 2: the score, how much of it could be measured, and why. */
export function MatchScoreCard({ tenderId }: { tenderId: string }) {
  const t = useTranslations('webCompliance.match');
  const describe = useApiErrorMessage();
  const match = useMatchScore(tenderId);
  return (
    <PanelFrame title={t('title')} icon={<TargetIcon aria-hidden="true" />}>
      {match.data !== undefined ? (
        <MatchBody match={match.data} />
      ) : match.error !== null ? (
        <p role="alert" className="text-destructive text-sm">
          {describe(match.error)}
        </p>
      ) : (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      )}
    </PanelFrame>
  );
}
