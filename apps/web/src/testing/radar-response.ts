import type { RadarResult, TenderRadarResponse } from '@pintell/contracts';

import { SAMPLE_CHECKED } from './radar-checked';
import { SAMPLE_FACTS } from './radar-fixtures';

const NOTICE_URL =
  'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00463901';

/** The day the radar tests read the sources' age on: two days after the list was fetched. */
export const TODAY = '2026-12-02';

/** The EOI rule as the API serves it beside `submission_period`. */
export const EOI_RULE = {
  paragraph: 'Annex XII, para 7.1 e.',
  quote:
    'e. Submission of Expressions of Interests: give firms sufficient time to respond to the REoI, normally no less than 10 Business Days.',
  highlights: ['normally no less than 10 Business Days'],
  title: 'Procurement Regulations for IPF Borrowers, 7th edition (September 2025)',
  url: 'https://thedocs.worldbank.org/en/doc/regulations.pdf',
  edition: 7,
};

/** A ready radar of OP00463901 (P178286): a short EOI period, a clear deadline, an unread project report. */
export const READY_RADAR: Extract<TenderRadarResponse, { state: 'ready' }> = {
  state: 'ready',
  computedAt: '2026-11-30T23:01:29.000Z',
  rulesVersion: 1,
  projectId: 'P178286',
  sources: {
    noticesCompared: 25,
    awardsCompared: 9,
    sanctionsFetchedAt: '2026-11-30T22:30:57.000Z',
    isrDate: '2026-06-23',
    isrSequence: 5,
    panelFetchedAt: null,
  },
  results: [
    {
      code: 'webmail_contact',
      scope: 'notice',
      basis: 'fact',
      outcome: 'signal',
      severity: 'medium',
      reason: null,
      checked: {},
      findings: [
        {
          kind: 'webmail_contact',
          severity: 'medium',
          confidence: 'verified',
          facts: { email: 'kred.piu@gmail.com' },
          evidence: [
            {
              kind: 'notice_text',
              quote: 'E-mail: kred.piu@gmail.com',
              highlights: ['kred.piu@gmail.com'],
              noticeId: 'OP00463901',
              url: NOTICE_URL,
              locator: null,
              page: null,
            },
          ],
        },
      ],
    },
    {
      code: 'submission_period',
      scope: 'notice',
      basis: 'rule',
      outcome: 'signal',
      severity: 'high',
      reason: null,
      checked: {},
      rule: EOI_RULE,
      findings: [
        {
          kind: 'submission_period_short',
          severity: 'high',
          confidence: 'verified',
          facts: SAMPLE_FACTS.submission_period_short,
          evidence: [
            {
              kind: 'notice_fields',
              quote: 'Published: 2026-09-06 · Deadline: 2026-09-10',
              highlights: ['2026-09-10'],
              noticeId: 'OP00463901',
              url: NOTICE_URL,
              locator: null,
              page: null,
            },
          ],
        },
      ],
    },
    {
      code: 'deadline_text',
      scope: 'notice',
      basis: 'fact',
      outcome: 'clear',
      severity: null,
      reason: null,
      checked: SAMPLE_CHECKED.deadline_text,
      findings: [],
    },
    {
      code: 'single_bid',
      scope: 'award',
      basis: 'rule',
      outcome: 'not_applicable',
      severity: null,
      reason: 'no_award',
      checked: {},
      findings: [],
    },
    {
      code: 'team_lead_change',
      scope: 'project',
      basis: 'fact',
      outcome: 'not_checked',
      severity: null,
      reason: 'no_team_lead_history',
      checked: {},
      findings: [],
    },
  ] satisfies RadarResult[],
};
