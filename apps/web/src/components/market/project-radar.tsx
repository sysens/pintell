import { RADAR_SEVERITIES, type RadarNoticeLevels } from '@pintell/contracts';
import { RadarIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { PanelFrame } from '@/components/tender-detail/panel-frame';
import { RadarContent, RadarProvenance } from '@/components/tender-detail/radar-block';
import { SeverityMark } from '@/components/tender-detail/radar-signal-row';
import { withLocale } from '@/i18n/locale-path';
import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';
import type { RadarView } from '@/lib/tenders/radar-view';

const LINK =
  'text-link focus-visible:ring-ring rounded-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2';

/**
 * The project's notices by the most serious level the radar raised on each,
 * and the newest high ones, so a flagged notice is a click away rather than
 * a filter away.
 */
function NoticeLevels({ levels, projectId }: { levels: RadarNoticeLevels; projectId: string }) {
  const t = useTranslations('webTenders.radarGuide.project');
  const locale = useLocale();
  const flagged = RADAR_SEVERITIES.filter((severity) => levels.counts[severity] > 0);
  const quiet =
    levels.checked - RADAR_SEVERITIES.reduce((sum, severity) => sum + levels.counts[severity], 0);
  const highList = tendersHref({ ...EMPTY_TENDER_QUERY, focus: false, projectId, radar: 'high' });
  return (
    <div className="flex flex-col gap-2 border-b px-4 py-3">
      <p className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <span>{t('checked', { count: levels.checked })}</span>
        {flagged.map((severity) => (
          <span key={severity} className="inline-flex items-center gap-2">
            <SeverityMark severity={severity} />
            <span className="text-heading font-semibold tabular-nums">
              {formatNumber(levels.counts[severity], locale)}
            </span>
          </span>
        ))}
        {levels.checked > 0 && quiet > 0 ? (
          <span className="text-muted-foreground">{t('quiet', { count: quiet })}</span>
        ) : null}
      </p>
      {levels.high.length === 0 ? null : (
        <div className="flex flex-col gap-1 text-xs">
          <span className="label-mono text-heading">{t('high')}</span>
          <ul className="flex flex-col gap-1">
            {levels.high.map((notice) => (
              <li key={notice.id} className="flex min-w-0 items-baseline gap-2">
                <Link
                  href={`${routes.tender(notice.id, notice.title)}#radar`}
                  className={`${LINK} truncate`}
                >
                  {notice.title ?? notice.id}
                </Link>
                <span className="label-mono text-muted-foreground shrink-0">{notice.id}</span>
              </li>
            ))}
          </ul>
          {levels.counts.high > levels.high.length ? (
            <Link href={highList} className={LINK}>
              {t('allHigh', { count: levels.counts.high })}
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}

/**
 * A project's risk radar on its page: its notices by level, then the buyer's
 * procurement record and the project's health, the checks every notice of
 * the project shares (docs/RADAR.md). The project page is members-only already.
 */
export function ProjectRadarPanel({ view, projectId }: { view: RadarView; projectId: string }) {
  const t = useTranslations('webTenders.radar');
  const locale = useLocale();
  return (
    <PanelFrame
      id="project-radar"
      title={t('title')}
      icon={<RadarIcon aria-hidden="true" />}
      description={t('projectDescription')}
      flush
      footer={view.state === 'ready' ? <RadarProvenance view={view} /> : undefined}
    >
      {view.state === 'ready' && view.noticeLevels !== null ? (
        <NoticeLevels levels={view.noticeLevels} projectId={projectId} />
      ) : null}
      <RadarContent
        view={view}
        pending={t('projectPending')}
        report={withLocale(routes.projectRadarReport(projectId), locale)}
      />
    </PanelFrame>
  );
}
