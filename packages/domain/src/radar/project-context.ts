import type { RadarEvidence, RadarResult } from '@pintell/contracts';

import { nameKey } from '../compliance/sanctions/names.js';
import { evidence } from './evidence.js';
import type { PanelCase, RadarInput, RadarProject } from './inputs.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

function leaderKeys(names: readonly string[]): Set<string> {
  return new Set(names.map((name) => nameKey(name)).filter((key) => key.length > 2));
}

/**
 * The Bank's task team leader changed between two ISRs. The Projects API's
 * team-lead field lags the ISRs (verified December 2026), so TenderRadar's
 * comparison of the two raised changes that had not happened; only ISR
 * covers are compared here.
 */
export function teamLeadChange(input: RadarInput): RadarResult {
  const code = 'team_lead_change';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const named = (input.isrReports ?? []).filter((report) => report.teamLeaders.length > 0);
  const [current, ...earlier] = named;
  if (current === undefined || earlier.length === 0) {
    return notChecked(code, 'no_team_lead_history', { reports: named.length });
  }
  const now = leaderKeys(current.teamLeaders);
  const before = earlier.find((report) =>
    [...leaderKeys(report.teamLeaders)].every((key) => !now.has(key)),
  );
  if (before === undefined) {
    return clear(code, { reports: named.length, leaders: current.teamLeaders.join('; ') });
  }
  return signal(code, [
    finding(
      'team_lead_change',
      'info',
      'human_check',
      {
        previous: before.teamLeaders.join('; '),
        previousIsr: before.archivedOn,
        current: current.teamLeaders.join('; '),
        currentIsr: current.archivedOn,
      },
      [current, before].flatMap((report) =>
        report.teamLeaderQuote === null
          ? []
          : [
              evidence('isr', report.teamLeaderQuote, {
                highlights: report.teamLeaders,
                url: report.url,
                page: 1,
                locator: `ISR ${report.archivedOn ?? ''}`,
              }),
            ],
      ),
    ),
  ]);
}

/** Words many project names share: never enough to tie a Panel case to a project. */
const GENERIC_PROJECT_WORDS = new Set([
  ...['project', 'projects', 'program', 'programme', 'proposed', 'additional', 'financing'],
  ...['phase', 'request', 'registered', 'not', 'pilot', 'first', 'second', 'third', 'fourth'],
  ...['development', 'policy', 'loan', 'credit', 'operation', 'grant'],
  ...['and', 'of', 'the', 'for', 'in', 'to', 'on', 'with', 'from', 'ii', 'iii', 'iv', 'vi'],
]);
/**
 * A case is tied to a project by name only in the same country, and only when
 * its title holds every distinctive word of the name, at least three:
 * "Power Development Project" and "Development Policy Loan 2" tie to nothing,
 * and "Uttar Pradesh Water Sector Restructuring" not to the Madhya Pradesh case.
 */
const MIN_SHARED_WORDS = 3;
/** TenderRadar read four; more only repeats the case. */
const MAX_PANEL_DOCUMENTS = 4;

function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

function distinctWords(text: string): Set<string> {
  return new Set(
    fold(text)
      .split(/[^a-z0-9]+/u)
      .filter((word) => word.length > 1 && !GENERIC_PROJECT_WORDS.has(word)),
  );
}

function sameCountry(left: string | null, right: string | null): boolean {
  const key = (country: string | null) => fold(country ?? '').replace(/[^a-z]/gu, '');
  return key(left) !== '' && key(left) === key(right);
}

/**
 * How a case names the project: by the id its title prints, or by the
 * project's name in the same country. In December 2026, 118 of 197 case
 * titles printed no id; by name, 53 of them tie to a World Bank project of
 * their country (14 to several: titles naming two projects, or a project and
 * its additional financing), and the name finds 54 of the 79 cases with an id.
 */
function namedBy(item: PanelCase, project: RadarProject): 'id' | 'name' | null {
  if (item.projectIds.includes(project.id)) {
    return 'id';
  }
  if (project.name === null || !sameCountry(item.country, project.country)) {
    return null;
  }
  const own = [...distinctWords(project.name)];
  const title = distinctWords(item.title);
  return own.length >= MIN_SHARED_WORDS && own.every((word) => title.has(word)) ? 'name' : null;
}

function caseEvidence(item: PanelCase): RadarEvidence {
  return evidence(
    'panel_case',
    [item.title, item.country, item.year, item.stage].filter((part) => part !== null).join(' · '),
    { highlights: [item.title], url: item.url, locator: 'Inspection Panel' },
  );
}

/**
 * A complaint about this project registered with the World Bank's
 * Inspection Panel: people affected by the project asked for an
 * investigation, which can lead to suspension or redesign. A case names the
 * project by its id or its name; the Bank's listing of the project's
 * documents may hold the Panel's notice or report (TenderRadar R18). The
 * country's other cases are context, not risk.
 */
export function inspectionPanel(input: RadarInput): RadarResult {
  const code = 'inspection_panel';
  const project = input.project;
  if (project === null) {
    return notApplicable(code, 'no_project');
  }
  if (input.panelCases === null) {
    return notChecked(code, 'no_panel_data');
  }
  const named = input.panelCases.flatMap((item) => {
    const by = namedBy(item, project);
    return by === null ? [] : [{ item, by }];
  });
  const cases = named.slice(0, 5).map(({ item, by }) =>
    finding(
      'inspection_panel_case',
      'medium',
      by === 'id' ? 'verified' : 'human_check',
      {
        case: item.title,
        year: item.year,
        stage: item.stage,
        country: item.country,
        matchedBy: by,
      },
      [caseEvidence(item)],
    ),
  );
  const documents = input.panelDocuments
    .slice(0, MAX_PANEL_DOCUMENTS)
    .map((document) =>
      finding(
        'inspection_panel_document',
        'medium',
        'verified',
        { docType: document.docType, title: document.title, date: document.docDate },
        [
          evidence(
            'panel_case',
            [document.docType, document.title, document.docDate]
              .filter((part) => part !== null)
              .join(' · '),
            { highlights: [document.docType], url: document.url, locator: 'Documents & Reports' },
          ),
        ],
      ),
    );
  const tied = new Set(named.map(({ item }) => item.id));
  const others = input.panelCases
    .filter((item) => !tied.has(item.id) && sameCountry(item.country, project.country))
    .sort((left, right) => (right.year ?? 0) - (left.year ?? 0));
  const country = others.slice(0, 1).map((latest) =>
    finding(
      'inspection_panel_country',
      'info',
      'verified',
      {
        country: latest.country,
        cases: others.length,
        latest: latest.title,
        latestYear: latest.year,
      },
      others.slice(0, 5).map(caseEvidence),
    ),
  );
  const findings = [...cases, ...documents, ...country];
  const checked = { project: project.id, cases: input.panelCases.length };
  return findings.length === 0 ? clear(code, checked) : signal(code, findings, checked);
}
