'use client';

import type { AssessmentScore, AssessmentStatus } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { CircleAlertIcon, GaugeIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useId } from 'react';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { readinessView } from '@/lib/compliance/readiness';
import { formatPercent } from '@/lib/format/numbers';

export interface ReadinessMeterProps {
  score: AssessmentScore;
  status: AssessmentStatus;
  /** A declaration is being written: the figures are a moment stale and say so. */
  saving: boolean;
}

/**
 * How ready the bid is: one track, two fills. The solid segment is what is
 * established, the lighter one runs on to what settling every unknown would
 * reach, and the empty rest is already lost. Both fractions are always
 * printed; `blocked` changes the colour and the sentence, never the numbers.
 */
export function ReadinessMeter({ score, status, saving }: ReadinessMeterProps) {
  const t = useTranslations('webCompliance.readiness');
  const importance = useTranslations('enums.importance');
  const locale = useLocale();
  const labelId = useId();
  const view = readinessView(score, status);
  if (view === null) {
    return null;
  }
  const percent = (value: number): string => formatPercent(value, locale);
  const established = percent(view.established);
  const reachable = percent(view.reachable);
  return (
    <PanelFrame
      title={<span id={labelId}>{t('title')}</span>}
      icon={<GaugeIcon aria-hidden="true" />}
      action={
        <span role="status" className="text-muted-foreground text-xs">
          {saving ? t('saving') : null}
        </span>
      }
      panelClassName="flex flex-col gap-4"
    >
      <dl className="grid grid-cols-2 gap-3">
        <Figure label={t('established')} value={established} strong />
        <Figure label={t('reachable')} value={reachable} />
      </dl>
      <div
        role="meter"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(view.established * 100)}
        aria-valuetext={t('valueText', { established, reachable })}
        className={cn(
          'bg-muted flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full',
          saving && 'opacity-70',
        )}
      >
        <span
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            view.blocked ? 'bg-destructive' : 'bg-success',
          )}
          style={{ width: `${String(view.segments.earned * 100)}%` }}
        />
        <span
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            view.blocked ? 'bg-destructive/30' : 'bg-success/30',
          )}
          style={{ width: `${String(view.segments.open * 100)}%` }}
        />
      </div>
      <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <LegendItem
          swatch={view.blocked ? 'bg-destructive' : 'bg-success'}
          label={t('legend.earned')}
          value={percent(view.segments.earned)}
        />
        <LegendItem
          swatch={view.blocked ? 'bg-destructive/30' : 'bg-success/30'}
          label={t('legend.open')}
          value={percent(view.segments.open)}
        />
        <LegendItem
          swatch="bg-muted border"
          label={t('legend.lost')}
          value={percent(view.segments.lost)}
        />
      </ul>
      <p
        className={cn(
          'flex items-start gap-2 text-sm leading-relaxed',
          view.blocked && 'text-destructive-foreground',
        )}
      >
        {view.blocked ? (
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        ) : null}
        {t(`note.${view.note}`)}
      </p>
      {view.byImportance.length > 1 ? (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2 border-t border-dashed pt-3">
          {view.byImportance.map((level) => (
            <div key={level.importance} className="flex flex-col">
              <dt className="text-muted-foreground text-xs">{importance(level.importance)}</dt>
              <dd className="text-heading text-sm font-semibold tabular-nums">
                {t('byImportance', { share: percent(level.established), count: level.count })}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </PanelFrame>
  );
}

/** One of the two fractions. The colon is for screen readers and plain-text copies. */
function Figure({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="bg-muted/40 flex flex-col gap-0.5 rounded-lg border px-3 py-2.5">
      <dt className="text-muted-foreground text-xs font-semibold">
        {label}
        <span className="sr-only">: </span>
      </dt>
      <dd
        className={cn(
          'font-display leading-tight font-semibold tabular-nums',
          strong ? 'text-heading text-[1.75rem]' : 'text-foreground text-xl',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function LegendItem({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn('inline-block size-2.5 rounded-sm', swatch)} />
      {label}: <span className="text-foreground font-semibold tabular-nums">{value}</span>
    </li>
  );
}
