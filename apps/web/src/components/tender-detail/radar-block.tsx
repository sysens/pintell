import {
  RADAR_PANEL_STALE_DAYS,
  RADAR_SANCTIONS_STALE_DAYS,
  RADAR_SEVERITIES,
  type RadarResult,
} from '@pintell/contracts';
import { DownloadIcon, RadarIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment } from 'react';

import { withLocale } from '@/i18n/locale-path';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import type { DetailViewer } from '@/lib/tenders/opportunity-blocks';
import { routes } from '@/lib/routes';
import type { RadarGroup, RadarView } from '@/lib/tenders/radar-view';

import { OpportunityBlock } from './opportunity-block';
import { RadarManualChecks } from './radar-manual-checks';
import { RadarFold } from './radar-signal-notes';
import { RadarColumns, RadarSignalRow, SeverityMark, useClearText } from './radar-signal-row';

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
    <div className="px-4 py-1.5">
      <RadarFold label={label}>
        <ul className="flex flex-col gap-1.5 py-2 pl-5">
          {results.map((result) => (
            <li key={result.code} className="text-xs leading-relaxed">
              <span className="text-heading font-medium">{enums(`radarCode.${result.code}`)}</span>
              <span className="text-muted-foreground"> — {note(result)}</span>
            </li>
          ))}
        </ul>
      </RadarFold>
    </div>
  );
}

function ScopeSection({ group }: { group: RadarGroup }) {
  const t = useTranslations('webTenders.radar');
  const enums = useTranslations('enums');
  const clearText = useClearText();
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
          note={clearText}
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

/** The download of the radar as an Excel workbook, a plain link to its route handler. */
function ReportLink({ href }: { href: string }) {
  const t = useTranslations('webTenders.radarReport');
  return (
    <a
      href={href}
      download
      className="label-mono text-foreground focus-visible:ring-ring ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 sm:min-h-0"
    >
      <DownloadIcon aria-hidden="true" className="size-3.5" />
      {t('download')}
    </a>
  );
}

/** The signals per level, as marks with their counts (levels with none left out), and the report. */
function Summary({
  counts,
  report,
}: {
  counts: Extract<RadarView, { state: 'ready' }>['counts'];
  report: string | undefined;
}) {
  const t = useTranslations('webTenders.radar');
  const locale = useLocale();
  const present = RADAR_SEVERITIES.filter((severity) => counts[severity] > 0);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-4 py-3">
      {present.length === 0 ? (
        <p className="text-sm">{t('none')}</p>
      ) : (
        <>
          <span className="sr-only">{t('summary')}:</span>
          {present.map((severity) => (
            <span key={severity} className="inline-flex items-center gap-2">
              <SeverityMark severity={severity} />
              <span className="text-heading text-sm font-semibold tabular-nums">
                {formatNumber(counts[severity], locale)}
              </span>
            </span>
          ))}
        </>
      )}
      {report === undefined ? null : <ReportLink href={report} />}
    </div>
  );
}

/**
 * When the radar ran and what it read, shown under the checks. A list older
 * than the radar's own staleness rules allow is marked, so an old screening
 * is not read as today's.
 */
export function RadarProvenance({ view }: { view: Extract<RadarView, { state: 'ready' }> }) {
  const t = useTranslations('webTenders.radar');
  const guide = useTranslations('webTenders.radarGuide.sources');
  const locale = useLocale();
  const { sources, stale } = view;
  const day = (at: string) => formatCalendarDate(at.slice(0, 10), locale);
  const dated = (source: string, old: boolean, days: number) =>
    old ? { text: guide('stale', { source, days }), stale: true } : { text: source };
  const lines: ({ text: string; stale?: boolean } | null)[] = [
    { text: t('computed', { date: day(view.computedAt), version: view.rulesVersion }) },
    sources.noticesCompared > 0
      ? {
          text: t('compared', { notices: sources.noticesCompared, awards: sources.awardsCompared }),
        }
      : null,
    sources.sanctionsFetchedAt === null
      ? null
      : dated(
          guide('sanctionsAsOf', { date: day(sources.sanctionsFetchedAt) }),
          stale.sanctions,
          RADAR_SANCTIONS_STALE_DAYS,
        ),
    sources.panelFetchedAt === null
      ? null
      : dated(
          guide('panelAsOf', { date: day(sources.panelFetchedAt) }),
          stale.panel,
          RADAR_PANEL_STALE_DAYS,
        ),
    sources.isrSequence === null || sources.isrDate === null
      ? null
      : { text: t('isr', { sequence: sources.isrSequence, date: day(sources.isrDate) }) },
  ];
  return (
    <>
      {lines
        .filter((line) => line !== null)
        .map((line, index) => (
          <Fragment key={line.text}>
            {index === 0 ? null : ' · '}
            {line.stale === true ? (
              <span className="text-warning-foreground font-medium">{line.text}</span>
            ) : (
              line.text
            )}
          </Fragment>
        ))}
    </>
  );
}

/** The radar's checks inside a block: the levels, then one section per scope; or why there are none yet. */
export function RadarContent({
  view,
  pending,
  report,
}: {
  view: RadarView;
  pending?: string;
  /** The path of the radar's Excel download, locale included. */
  report?: string;
}) {
  const t = useTranslations('webTenders.radar');
  if (view.state === 'pending') {
    return <p className="text-muted-foreground px-4 py-3.5 text-sm">{pending ?? t('pending')}</p>;
  }
  return (
    <>
      <Summary counts={view.counts} report={report} />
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
 * says why instead of passing as clean; what it does not check is listed
 * under it. Members only, like the other panels.
 */
export function RadarBlock({
  view,
  viewer,
  tenderId,
}: {
  view: RadarView;
  viewer: DetailViewer;
  tenderId: string;
}) {
  const t = useTranslations('webTenders.radar');
  const locale = useLocale();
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
      <RadarContent view={view} report={withLocale(routes.tenderRadarReport(tenderId), locale)} />
      <RadarManualChecks />
    </OpportunityBlock>
  );
}
