import {
  type AwardFeedItem,
  BIDDER_ROLES,
  RADAR_SCOPES,
  RADAR_SEVERITIES,
  type RadarEvidence,
  type RadarResult,
  type TenderRadarResponse,
} from '@pintell/contracts';

import type { Cell, Sheet } from '@/lib/export/sheet';

import {
  AWARD_COLUMNS,
  COVERAGE_COLUMNS,
  MANUAL_COLUMNS,
  type RadarReportTexts,
  SIGNAL_COLUMNS,
  SOURCE_COLUMNS,
} from './radar-report-words';

export type ReadyRadar = Extract<TenderRadarResponse, { state: 'ready' }>;

/** What the report is of: a notice, or a project when `projectId` is the subject itself. */
export interface RadarReportSubject {
  readonly kind: 'notice' | 'project';
  readonly id: string;
  readonly title: string | null;
  readonly country: string | null;
  readonly projectId: string | null;
  /** The page on Pintell the report was downloaded from. */
  readonly pageUrl: string;
}

export interface RadarReportInput {
  readonly subject: RadarReportSubject;
  readonly radar: ReadyRadar;
  /** The project's awards, newest first; null without a project. */
  readonly awards: { readonly items: readonly AwardFeedItem[]; readonly total: number } | null;
}

/** Excel stores at most 32,767 characters in a cell; a longer quote is cut, never the file. */
const CELL_LIMIT = 32_000;
/** Source texts per finding in the signals sheet. */
const QUOTES = 5;

function clip(text: string): string {
  return text.length > CELL_LIMIT ? `${text.slice(0, CELL_LIMIT)}…` : text;
}

function results(radar: ReadyRadar): RadarResult[] {
  return RADAR_SCOPES.flatMap((scope) => radar.results.filter((result) => result.scope === scope));
}

function summary({ subject, radar, awards }: RadarReportInput, texts: RadarReportTexts): Cell[][] {
  const counts = RADAR_SEVERITIES.map((severity) => {
    const count = radar.results.filter(
      (result) => result.outcome === 'signal' && result.severity === severity,
    ).length;
    return `${texts.severity(severity)} ${String(count)}`;
  });
  const rows: [string, string | null][] = [
    [texts.label(subject.kind), subject.id],
    [texts.label('title'), subject.title],
    [texts.label('project'), subject.kind === 'notice' ? subject.projectId : null],
    [texts.label('country'), subject.country],
    [texts.label('signals'), counts.join(' · ')],
    [texts.label('pending'), radar.projectPending === true ? texts.projectPending : null],
    [texts.label('sources'), texts.provenance.join('\n')],
    [
      texts.label('awards'),
      awards === null ? null : texts.awardsShown(awards.items.length, awards.total),
    ],
    [texts.label('page'), subject.pageUrl],
    [texts.label('about'), texts.description],
    [texts.label('readMe'), texts.readMe],
  ];
  return [
    [texts.label('heading')],
    ...rows
      .filter((row): row is [string, string] => row[1] !== null)
      .map(([key, value]) => [key, clip(value)]),
  ];
}

function quoted(evidence: RadarEvidence, texts: RadarReportTexts): string {
  const where = [texts.evidenceKind(evidence), evidence.noticeId, evidence.locator]
    .filter((part) => part !== null && part !== '')
    .join(' · ');
  const page = evidence.page === null ? '' : ` (${texts.label('pageNo')} ${String(evidence.page)})`;
  return `“${evidence.quote}” — ${where}${page}`;
}

function signals(input: RadarReportInput, texts: RadarReportTexts): Cell[][] {
  const header = SIGNAL_COLUMNS.map(texts.column);
  const rows = results(input.radar)
    .filter((result) => result.outcome === 'signal')
    .flatMap((result) =>
      result.findings.map((finding): Cell[] => {
        const evidence = finding.evidence.slice(0, QUOTES);
        return [
          null,
          texts.scope(result),
          texts.severity(result.severity ?? 'info'),
          texts.code(result),
          texts.basis(result),
          clip(texts.finding(finding)),
          texts.severity(finding.severity),
          texts.confidence(finding),
          texts.whatToDo(result),
          clip(evidence.map((item) => quoted(item, texts)).join('\n\n')),
          clip([...new Set(evidence.flatMap((item) => item.highlights))].join(' | ')),
          [...new Set(evidence.flatMap((item) => (item.url === null ? [] : [item.url])))].join(
            '\n',
          ),
          result.rule === undefined ? null : `${result.rule.paragraph} — ${result.rule.title}`,
          result.rule === undefined ? null : clip(result.rule.quote),
          result.rule?.url ?? null,
          null,
        ];
      }),
    )
    .map((row, index) => [index + 1, ...row.slice(1)]);
  return [header, ...rows];
}

function coverage(input: RadarReportInput, texts: RadarReportTexts): Cell[][] {
  const header = COVERAGE_COLUMNS.map(texts.column);
  const rows = results(input.radar).map((result): Cell[] => [
    texts.scope(result),
    texts.code(result),
    texts.basis(result),
    texts.outcome(result),
    result.severity === null || result.outcome !== 'signal'
      ? null
      : texts.severity(result.severity),
    result.outcome === 'signal' ? result.findings.length : null,
    result.outcome === 'signal'
      ? texts.hint(result)
      : result.outcome === 'clear'
        ? texts.clear(result)
        : texts.reason(result),
  ]);
  return [header, ...rows];
}

function awardRows(award: AwardFeedItem, texts: RadarReportTexts): Cell[][] {
  return BIDDER_ROLES.flatMap((role) =>
    award.bidders[role].map((bidder): Cell[] => [
      award.noticeId,
      award.awardDate === null ? null : texts.date(award.awardDate),
      award.title,
      texts.role(role),
      bidder.name,
      bidder.country,
      bidder.jvMembers.join('; ') || null,
      bidder.bidPrice === null ? null : texts.money(bidder.bidPrice),
      bidder.evaluatedPrice === null ? null : texts.money(bidder.evaluatedPrice),
      role === 'awarded' && award.contractPrice !== null ? texts.money(award.contractPrice) : null,
      bidder.reason,
      award.sourceUrl,
    ]),
  );
}

function awards({ awards: list }: RadarReportInput, texts: RadarReportTexts): Cell[][] {
  const header = AWARD_COLUMNS.map(texts.column);
  if (list === null || list.items.length === 0) {
    return [header, [texts.noAwards]];
  }
  return [header, ...list.items.flatMap((award) => awardRows(award, texts))];
}

function sources(input: RadarReportInput, texts: RadarReportTexts): Cell[][] {
  const seen = new Map<string, Cell[]>();
  for (const result of input.radar.results) {
    if (result.rule !== undefined && !seen.has(result.rule.url)) {
      seen.set(result.rule.url, [texts.column('rule'), result.rule.title, result.rule.url]);
    }
    for (const evidence of result.findings.flatMap((finding) => finding.evidence)) {
      if (evidence.url !== null && !seen.has(evidence.url)) {
        const where = [evidence.noticeId, evidence.locator].filter((part) => part !== null);
        seen.set(evidence.url, [
          texts.evidenceKind(evidence),
          where.join(' · ') || null,
          evidence.url,
        ]);
      }
    }
  }
  return [SOURCE_COLUMNS.map(texts.column), ...seen.values()];
}

/**
 * A radar as a workbook, after TenderRadar's: a summary, the signals one
 * finding a row with its source texts, Bank rule and a column for the
 * reviewer's notes, every check's coverage (found nothing, could not run and
 * why), the project's awards bidder by bidder, the manual checks and the
 * sources. Quotes stay verbatim; everything else is in the reader's language.
 */
export function radarSheets(input: RadarReportInput, texts: RadarReportTexts): Sheet[] {
  return [
    { name: texts.sheet.summary, rows: summary(input, texts) },
    { name: texts.sheet.signals, rows: signals(input, texts) },
    { name: texts.sheet.coverage, rows: coverage(input, texts) },
    { name: texts.sheet.awards, rows: awards(input, texts) },
    {
      name: texts.sheet.manual,
      rows: [
        MANUAL_COLUMNS.map(texts.column),
        ...texts.manual.map((item) => [item.name, item.how, null]),
      ],
    },
    { name: texts.sheet.sources, rows: sources(input, texts) },
  ];
}
