'use client';

import type { SanctionsScreening, ScreeningMatchView } from '@pintell/contracts';
import {
  CircleCheckIcon,
  CircleDashedIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useLocale, useTimeZone, useTranslations } from 'next-intl';
import { useId } from 'react';

import { PanelState } from '@/components/compliance/panel-state';
import { formatCalendarDate, formatInstant } from '@/lib/format/dates';
import { formatPercent } from '@/lib/format/numbers';
import { useScreening } from '@/lib/profile/queries';

function MatchItem({ match }: { match: ScreeningMatchView }) {
  const t = useTranslations('webProfile.screening.match');
  const locale = useLocale();
  const facts: readonly { label: string; value: string }[] = [
    { label: t('yours'), value: match.matchedName },
    { label: t('score'), value: formatPercent(match.score, locale) },
    { label: t('sanctionedBy'), value: match.sanctionedBy ?? t('notStated') },
    { label: t('nationality'), value: match.nationality ?? t('notStated') },
    {
      label: t('until'),
      value: match.until === null ? t('ongoing') : formatCalendarDate(match.until, locale),
    },
    { label: t('source'), value: match.source },
  ];
  return (
    <li className="bg-background flex flex-col gap-2 rounded-md border p-3">
      <p className="text-sm">
        <span className="text-muted-foreground text-xs">{t('listed')}: </span>
        <span className="text-heading font-semibold">{match.name}</span>
      </p>
      <dl className="grid gap-x-4 gap-y-1.5 text-xs @lg:grid-cols-2 @3xl:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label} className="flex flex-col">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="text-foreground">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function ScreeningResult({ screening }: { screening: SanctionsScreening }) {
  const t = useTranslations('webProfile.screening');
  const locale = useLocale();
  const timeZone = useTimeZone() ?? 'Asia/Tashkent';
  const checked = formatInstant(screening.checkedAt, locale, timeZone);
  const possible = screening.result === 'possible_match';
  const Icon = possible ? TriangleAlertIcon : CircleCheckIcon;
  return (
    <div className="flex flex-col gap-2">
      <p className="flex items-start gap-2 text-sm">
        <Icon
          aria-hidden="true"
          className={
            possible
              ? 'text-warning-foreground mt-0.5 size-4 shrink-0'
              : 'text-success-foreground mt-0.5 size-4 shrink-0'
          }
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-heading font-semibold">
            {possible ? t('possible') : t('clear')}
          </span>
          <span className="text-muted-foreground text-xs leading-relaxed">
            {possible ? t('possibleBody') : t('clearBody')}
          </span>
        </span>
      </p>
      {possible && screening.matches.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-heading text-xs font-semibold">{t('matches')}</p>
          <ul className="flex flex-col gap-2">
            {screening.matches.map((match) => (
              <MatchItem key={`${match.entryId}-${match.matchedName}`} match={match} />
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-muted-foreground text-xs tabular-nums">
        {t('checkedAt', { date: `${checked.date}, ${checked.time}` })}
      </p>
      {screening.sources.length === 0 ? null : (
        <p className="text-muted-foreground text-xs">
          {t('sources', { sources: screening.sources.join('; ') })}
        </p>
      )}
    </div>
  );
}

/**
 * The latest sanctions screening of the firm's names (M3 §5), beside the
 * debarment declaration it informs. A close name is only ever "a possible
 * match, please review": names differ between Latin and Cyrillic spellings,
 * so no screening result is presented as a finding, and the declaration
 * stays the firm's own responsibility.
 */
export function ScreeningStatus() {
  const t = useTranslations('webProfile.screening');
  const query = useScreening();
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="bg-muted/30 flex flex-col gap-3 rounded-lg border p-3 sm:p-4"
    >
      <div className="flex flex-col gap-0.5">
        <h3 id={headingId} className="text-heading flex items-center gap-1.5 text-sm font-semibold">
          <ShieldCheckIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          {t('title')}
        </h3>
        <p className="text-muted-foreground text-xs">{t('lead')}</p>
      </div>
      <PanelState
        data={query.data}
        error={query.error}
        onRetry={() => void query.refetch()}
        rows={1}
      >
        {({ screening }) =>
          screening === null ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <CircleDashedIcon aria-hidden="true" className="size-4 shrink-0" />
              {t('notYet')}
            </p>
          ) : (
            <ScreeningResult screening={screening} />
          )
        }
      </PanelState>
      <p className="text-muted-foreground border-t pt-2 text-xs leading-relaxed">
        {t('responsibility')}
      </p>
    </section>
  );
}
