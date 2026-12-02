import { RADAR_SEVERITIES, type RadarResult } from '@pintell/contracts';
import { ChevronRightIcon, RadarIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { formatCalendarDate } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import type { RadarGroup, RadarView } from '@/lib/tenders/radar-view';

import { OpportunityBlock } from './opportunity-block';
import { RadarColumns, RadarSignalRow, SeverityMark } from './radar-signal-row';

const SUMMARY =
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-semibold outline-none focus-visible:ring-2 sm:min-h-0 [&::-webkit-details-marker]:hidden';

/** Checks that found nothing, or could not run, folded under one line each: coverage, not noise. */
function QuietChecks({
  label,
  results,
  note,
}: {
  label: string;
  results: readonly RadarResult[];
  note: (result: RadarResult) => string;
}) {
  const enums = useTranslations('enums');
  if (results.length === 0) {
    return null;
  }
  return (
    <details className="group px-4 py-1.5">
      <summary className={SUMMARY}>
        <ChevronRightIcon
          aria-hidden="true"
          className="size-3.5 transition-transform duration-150 group-open:rotate-90"
        />
        {label}
      </summary>
      <ul className="flex flex-col gap-1.5 py-2 pl-5">
        {results.map((result) => (
          <li key={result.code} className="text-xs leading-relaxed">
            <span className="text-heading font-medium">{enums(`radarCode.${result.code}`)}</span>
            <span className="text-muted-foreground"> — {note(result)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function ScopeSection({ group }: { group: RadarGroup }) {
  const t = useTranslations('webTenders.radar');
  const enums = useTranslations('enums');
  const headingId = `radar-${group.scope}`;
  return (
    <section aria-labelledby={headingId} className="border-t first:border-t-0">
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pt-3.5 pb-2">
        <h3 id={headingId} className="label-mono text-heading">
          {enums(`radarScope.${group.scope}`)}
        </h3>
        <span className="label-mono text-muted-foreground">
          {t('scopeCount', { count: group.signals.length })}
        </span>
      </header>
      {group.signals.length === 0 ? null : (
        <>
          <RadarColumns />
          <ul className="divide-y">
            {group.signals.map((result) => (
              <RadarSignalRow key={result.code} result={result} />
            ))}
          </ul>
        </>
      )}
      <div className="flex flex-col pb-2">
        <QuietChecks
          label={t('clear', { count: group.clear.length })}
          results={group.clear}
          note={(result) => enums(`radarCodeHint.${result.code}`)}
        />
        <QuietChecks
          label={t('notChecked', { count: group.notChecked.length })}
          results={group.notChecked}
          note={(result) =>
            result.reason === null ? t('noValue') : enums(`radarReason.${result.reason}`)
          }
        />
      </div>
    </section>
  );
}

/** The signals per level, as marks with their counts; levels with none are left out. */
function Summary({ counts }: { counts: Extract<RadarView, { state: 'ready' }>['counts'] }) {
  const t = useTranslations('webTenders.radar');
  const locale = useLocale();
  const present = RADAR_SEVERITIES.filter((severity) => counts[severity] > 0);
  if (present.length === 0) {
    return <p className="px-4 py-3 text-sm">{t('none')}</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-4 py-3">
      <span className="sr-only">{t('summary')}:</span>
      {present.map((severity) => (
        <span key={severity} className="inline-flex items-center gap-2">
          <SeverityMark severity={severity} />
          <span className="text-heading text-sm font-semibold tabular-nums">
            {formatNumber(counts[severity], locale)}
          </span>
        </span>
      ))}
    </div>
  );
}

/** When the radar ran and what it read: shown under the checks. */
export function RadarProvenance({ view }: { view: Extract<RadarView, { state: 'ready' }> }) {
  const t = useTranslations('webTenders.radar');
  const locale = useLocale();
  const { sources } = view;
  const lines = [
    t('computed', {
      date: formatCalendarDate(view.computedAt.slice(0, 10), locale),
      version: view.rulesVersion,
    }),
    sources.noticesCompared > 0
      ? t('compared', { notices: sources.noticesCompared, awards: sources.awardsCompared })
      : null,
    sources.sanctionsFetchedAt === null
      ? null
      : t('sanctionsAsOf', {
          date: formatCalendarDate(sources.sanctionsFetchedAt.slice(0, 10), locale),
        }),
    sources.isrSequence === null || sources.isrDate === null
      ? null
      : t('isr', {
          sequence: sources.isrSequence,
          date: formatCalendarDate(sources.isrDate, locale),
        }),
  ];
  return <>{lines.filter((line): line is string => line !== null).join(' · ')}</>;
}

/** The radar's checks inside a block: the levels, then one section per scope; or why there are none yet. */
export function RadarContent({ view, pending }: { view: RadarView; pending?: string }) {
  const t = useTranslations('webTenders.radar');
  if (view.state === 'pending') {
    return <p className="text-muted-foreground px-4 py-3.5 text-sm">{pending ?? t('pending')}</p>;
  }
  return (
    <>
      <Summary counts={view.counts} />
      {view.projectPending ? (
        <p className="text-warning-foreground border-b px-4 py-3 text-sm font-medium">
          {t('projectChecksPending')}
        </p>
      ) : null}
      {view.groups.map((group) => (
        <ScopeSection key={group.scope} group={group} />
      ))}
    </>
  );
}

/**
 * The tender risk radar: deterministic checks of this notice, its award, the
 * buyer's record and the project's health, grouped by what they judge. Every
 * finding names its facts and quotes its source; a check that could not run
 * says why instead of passing as clean. Members only, like the other panels.
 */
export function RadarBlock({ view, viewer }: { view: RadarView; viewer: DetailViewer }) {
  const t = useTranslations('webTenders.radar');
  return (
    <OpportunityBlock
      id="radar"
      viewer={viewer}
      title={t('title')}
      icon={<RadarIcon aria-hidden="true" />}
      description={t('description')}
      flush
      footer={view.state === 'ready' ? <RadarProvenance view={view} /> : undefined}
    >
      <RadarContent view={view} />
    </OpportunityBlock>
  );
}
