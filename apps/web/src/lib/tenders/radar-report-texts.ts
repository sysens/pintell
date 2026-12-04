import 'server-only';

import { RADAR_PANEL_STALE_DAYS, RADAR_SANCTIONS_STALE_DAYS } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { getTranslations } from 'next-intl/server';

import { hasAction } from '@/components/tender-detail/radar-signal-notes';
import { formatCalendarDate } from '@/lib/format/dates';
import { formatMoney } from '@/lib/format/numbers';

import { factLabels, radarFactValues } from './radar-facts';
import type { ReadyRadar } from './radar-report';
import type { RadarReportTexts } from './radar-report-words';
import { radarView } from './radar-view';

const MANUAL = ['amendments', 'links', 'owners', 'media', 'banks', 'step'] as const;

/**
 * The report's words in `locale`, from the same messages the risk block
 * shows: finding sentences, what each check read, what to do, the sources'
 * dates and their staleness (`radarView`), the manual checks.
 */
export async function radarReportTexts(
  locale: Locale,
  radar: ReadyRadar,
  kind: 'notice' | 'project',
  today: string,
): Promise<RadarReportTexts> {
  const [report, radarT, enums, clear, guide, questions] = await Promise.all([
    getTranslations({ locale, namespace: 'webTenders.radarReport' }),
    getTranslations({ locale, namespace: 'webTenders.radar' }),
    getTranslations({ locale, namespace: 'enums' }),
    getTranslations({ locale, namespace: 'webTenders.radarClear' }),
    getTranslations({ locale, namespace: 'webTenders.radarGuide' }),
    getTranslations({ locale, namespace: 'webCompliance.decision.radar.question' }),
  ]);
  const labels = factLabels(radarT, enums);
  const day = (at: string) => formatCalendarDate(at.slice(0, 10), locale);
  const view = radarView(radar, today);
  const stale = view?.state === 'ready' ? view.stale : { sanctions: false, panel: false };
  const dated = (source: string, old: boolean, days: number) =>
    old ? guide('sources.stale', { source, days }) : source;
  const { sources } = radar;
  const provenance = [
    radarT('computed', { date: day(radar.computedAt), version: radar.rulesVersion }),
    sources.noticesCompared > 0
      ? radarT('compared', { notices: sources.noticesCompared, awards: sources.awardsCompared })
      : null,
    sources.sanctionsFetchedAt === null
      ? null
      : dated(
          guide('sources.sanctionsAsOf', { date: day(sources.sanctionsFetchedAt) }),
          stale.sanctions,
          RADAR_SANCTIONS_STALE_DAYS,
        ),
    sources.panelFetchedAt === null
      ? null
      : dated(
          guide('sources.panelAsOf', { date: day(sources.panelFetchedAt) }),
          stale.panel,
          RADAR_PANEL_STALE_DAYS,
        ),
    sources.isrSequence === null || sources.isrDate === null
      ? null
      : radarT('isr', { sequence: sources.isrSequence, date: day(sources.isrDate) }),
  ].filter((line): line is string => line !== null);
  return {
    sheet: {
      summary: report('sheet.summary'),
      signals: report('sheet.signals'),
      coverage: report('sheet.coverage'),
      awards: report('sheet.awards'),
      manual: report('sheet.manual'),
      sources: report('sheet.sources'),
    },
    label: (key) => report(`label.${key}`),
    column: (key) => report(`column.${key}`),
    code: (result) => enums(`radarCode.${result.code}`),
    hint: (result) => enums(`radarCodeHint.${result.code}`),
    scope: (result) => enums(`radarScope.${result.scope}`),
    basis: (result) => enums(`radarBasis.${result.basis}`),
    outcome: (result) => report(`outcome.${result.outcome}`),
    severity: (severity) => enums(`radarSeverity.${severity}`),
    confidence: (finding) => enums(`radarConfidence.${finding.confidence}`),
    reason: (result) =>
      result.reason === null ? radarT('noValue') : enums(`radarReason.${result.reason}`),
    finding: (finding) =>
      enums(`radarFinding.${finding.kind}`, radarFactValues(finding, locale, labels)),
    clear: (result) =>
      clear(result.code, radarFactValues({ facts: result.checked }, locale, labels)),
    whatToDo: (result) =>
      [
        hasAction(result.code) ? guide(`action.${result.code}`) : null,
        guide('ask', { question: questions(result.code) }),
      ]
        .filter((part): part is string => part !== null)
        .join(' '),
    evidenceKind: (evidence) => enums(`radarEvidenceKind.${evidence.kind}`),
    role: (role) => enums(`bidderRole.${role}`),
    date: (iso) => formatCalendarDate(iso, locale),
    money: (money) => formatMoney(money, locale),
    provenance,
    description: kind === 'notice' ? radarT('description') : radarT('projectDescription'),
    readMe: report('readMe'),
    projectPending: radarT('projectChecksPending'),
    awardsShown: (shown, total) => report('awardsShown', { shown, total }),
    noAwards: report('noAwards'),
    manual: MANUAL.map((item) => ({
      name: guide(`manual.items.${item}.name`),
      how: guide(`manual.items.${item}.how`),
    })),
  };
}
