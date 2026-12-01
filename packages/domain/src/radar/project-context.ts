import type { RadarResult } from '@pintell/contracts';

import { nameKey } from '../compliance/sanctions/names.js';
import { evidence } from './evidence.js';
import type { RadarInput } from './inputs.js';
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

/**
 * A complaint about this project registered with the World Bank's
 * Inspection Panel: people affected by the project asked for an
 * investigation, which can lead to suspension or redesign.
 */
export function inspectionPanel(input: RadarInput): RadarResult {
  const code = 'inspection_panel';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  if (input.panelCases === null) {
    return notChecked(code, 'no_panel_data');
  }
  const projectId = input.project.id;
  const cases = input.panelCases.filter((item) => item.projectIds.includes(projectId));
  if (cases.length === 0) {
    return clear(code, { project: projectId });
  }
  return signal(
    code,
    cases
      .slice(0, 5)
      .map((item) =>
        finding(
          'inspection_panel_case',
          'medium',
          'verified',
          { case: item.title, year: item.year, stage: item.stage, country: item.country },
          [
            evidence(
              'panel_case',
              [item.title, item.country, item.year, item.stage]
                .filter((part) => part !== null)
                .join(' · '),
              { highlights: [item.title], url: item.url, locator: 'Inspection Panel' },
            ),
          ],
        ),
      ),
  );
}
