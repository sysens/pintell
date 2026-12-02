'use client';

import type { DecisionRadar } from '@pintell/contracts';
import { ArrowRightIcon, RadarIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { SeverityMark, useFindingText } from '@/components/tender-detail/radar-signal-row';
import { Link } from '@/i18n/navigation';

const LINK =
  'text-link focus-visible:ring-ring inline-flex items-center gap-1 rounded-sm text-xs font-semibold outline-none hover:underline focus-visible:ring-2';

/**
 * The radar's part of the decision (docs/RADAR.md): its high and medium
 * signals as questions to put to the buyer before bidding — never findings of
 * wrongdoing — each with what was found, and the evidence one link away in the
 * tender's risk-signals block. A radar that did not run, does not cover the
 * bank or could not be read says so: none of them reads as "no risk".
 */
export function DecisionRadarSection({
  radar,
  radarHref,
}: {
  /** Null or absent: the radar could not be read. */
  radar: DecisionRadar | null | undefined;
  /** The tender's risk-signals block. */
  radarHref: string;
}) {
  const t = useTranslations('webCompliance.decision.radar');
  const enums = useTranslations('enums');
  const text = useFindingText();
  const headingId = useId();
  const signals = radar?.state === 'ready' ? radar.signals : [];
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 id={headingId} className="text-heading flex items-center gap-1.5 text-sm font-semibold">
        <RadarIcon aria-hidden="true" className="text-warning-foreground size-4 shrink-0" />
        {t('title')}
        {signals.length > 0 ? (
          <span className="text-muted-foreground font-normal tabular-nums">({signals.length})</span>
        ) : null}
      </h3>
      {radar?.state === 'ready' ? (
        <>
          <p className="text-muted-foreground text-xs">
            {signals.length > 0 ? t('lead') : t('none')}
          </p>
          {radar.projectPending === true ? (
            <p className="text-warning-foreground text-xs font-medium">{t('projectPending')}</p>
          ) : null}
          {signals.length > 0 ? (
            <ul className="flex flex-col divide-y rounded-md border">
              {signals.map((signal) => (
                <li
                  key={signal.code}
                  data-radar={signal.code}
                  className="flex flex-col gap-1 px-3 py-2.5"
                >
                  <SeverityMark severity={signal.severity} />
                  <p className="text-heading text-sm leading-snug font-semibold">
                    {t(`question.${signal.code}`)}
                  </p>
                  <p className="text-muted-foreground text-xs leading-relaxed break-words">
                    <span className="text-foreground font-medium">
                      {enums(`radarCode.${signal.code}`)}
                    </span>
                    {signal.finding === null ? null : <> — {text(signal.finding)}</>}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
          {radar.minorSignals > 0 ? (
            <p className="text-muted-foreground text-xs">
              {t('minor', { count: radar.minorSignals })}
            </p>
          ) : null}
          {radar.notChecked > 0 ? (
            <p className="text-muted-foreground text-xs">
              {t('notChecked', { count: radar.notChecked })}
            </p>
          ) : null}
          <Link href={radarHref} className={LINK}>
            {t('evidence')}
            <ArrowRightIcon aria-hidden="true" className="size-3.5" />
          </Link>
        </>
      ) : (
        <p className="text-muted-foreground text-xs">
          {radar === null || radar === undefined ? t('unread') : t(radar.state)}
        </p>
      )}
    </section>
  );
}
