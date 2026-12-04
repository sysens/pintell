import type { RadarResult, TenderRadarResponse } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { buildChatRequest } from './build-request.js';
import { RADAR_RECORD_MAX_CHARS, radarRecord } from './radar-record.js';
import { CHAT_SYSTEM_PROMPT } from './system-prompt.js';

const AWARD_URL =
  'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00412999';

const result = (overrides: Partial<RadarResult>): RadarResult => ({
  code: 'deadline_text',
  scope: 'notice',
  basis: 'fact',
  outcome: 'clear',
  severity: null,
  reason: null,
  checked: {},
  findings: [],
  ...overrides,
});

const singleBid = result({
  code: 'single_bid',
  scope: 'award',
  basis: 'rule',
  outcome: 'signal',
  severity: 'medium',
  findings: [
    {
      kind: 'single_bid',
      severity: 'medium',
      confidence: 'verified',
      facts: { winner: 'Royal Dizayn', method: 'RFB', usd: 1_200_000 },
      evidence: [
        {
          kind: 'award_text',
          quote: 'Bidder Name: Royal Dizayn  Evaluated Bid Price: USD 1,200,000',
          highlights: ['Royal Dizayn'],
          noticeId: 'OP00412999',
          url: AWARD_URL,
          locator: null,
          page: null,
        },
      ],
    },
  ],
});

const shortPeriod = result({
  code: 'submission_period',
  basis: 'rule',
  outcome: 'signal',
  severity: 'high',
  findings: [
    {
      kind: 'submission_period_short',
      severity: 'high',
      confidence: 'verified',
      facts: { businessDays: 4, minimum: 10, published: '2026-09-07' },
      evidence: [],
    },
  ],
});

const ready = (results: RadarResult[]): TenderRadarResponse => ({
  state: 'ready',
  computedAt: '2026-12-01T05:17:00.000Z',
  rulesVersion: 2,
  projectId: 'P162263',
  results,
  sources: {
    noticesCompared: 3,
    awardsCompared: 2,
    sanctionsFetchedAt: null,
    isrDate: null,
    isrSequence: null,
    panelFetchedAt: null,
  },
});

describe('radarRecord', () => {
  it('lists every signal worst first with its facts, quote and link, and closes the list', () => {
    const missing = result({
      code: 'isr_rating',
      scope: 'project',
      outcome: 'not_checked',
      reason: 'no_isr',
    });
    const record = radarRecord('OP00463901', ready([singleBid, result({}), shortPeriod, missing]));
    expect(record).toMatchObject({ noticeId: 'OP00463901', section: 'radar' });
    const { content } = record;
    expect(content.indexOf('[high] submission period')).toBeLessThan(
      content.indexOf('[medium] single bid'),
    );
    expect(content).toContain('business days 4; minimum 10; published 2026-09-07.');
    expect(content).toContain(
      `"Bidder Name: Royal Dizayn Evaluated Bid Price: USD 1,200,000" — ${AWARD_URL}`,
    );
    expect(content).toContain('never a finding of wrongdoing');
    expect(content).toContain('No other check raised a signal.');
    expect(content).toContain('Ran and found nothing (1): deadline text.');
    expect(content).toContain('so not clean (1): isr rating (no isr).');
    expect(content).not.toMatch(/[a-z]_[a-z]/u);
  });

  it('gives facts their units as the tender page does, never as identifiers (P176114)', () => {
    const lag = result({
      code: 'disbursement_lag',
      scope: 'project',
      outcome: 'signal',
      severity: 'high',
      findings: [
        {
          kind: 'disbursement_lag',
          severity: 'high',
          confidence: 'verified',
          facts: { loan: 'IBRD-92840', revised: 177, percent: 20.45, elapsed: 0.98, monthsLeft: 1 },
          evidence: [],
        },
      ],
    });
    const { content } = radarRecord('OP00468997', ready([lag]));
    expect(content).toContain('[high] disbursement lag — about the project');
    expect(content).toContain(
      'loan IBRD-92840; revised US$ 177 m; percent 20.45%; elapsed 98%; months left 1.',
    );
    expect(content).not.toMatch(/[a-z]_[a-z]|[a-z][A-Z]|=/u);
  });

  it('names the Bank rule a signal measures against, with its governing words and link', () => {
    const withRule = {
      ...shortPeriod,
      rule: {
        paragraph: 'Annex XII, para 7.1 e.',
        quote: 'e. Submission of Expressions of Interests: normally no less than 10 Business Days.',
        highlights: ['normally no less than 10 Business Days'],
        title: 'Procurement Regulations for IPF Borrowers, 7th edition (September 2025)',
        url: 'https://thedocs.worldbank.org/regulations.pdf',
        edition: 7,
      },
    };
    const { content } = radarRecord('OP00463901', ready([withRule]));
    expect(content).toContain(
      'Bank rule (Procurement Regulations for IPF Borrowers, 7th edition (September 2025), Annex XII, para 7.1 e.): "normally no less than 10 Business Days" — https://thedocs.worldbank.org/regulations.pdf',
    );
  });

  it('says the radar found nothing only when it ran', () => {
    const { content } = radarRecord('OP00463901', ready([result({})]));
    expect(content).toContain('No check raised a signal.');
    expect(content).not.toContain('Signals raised');
    expect(content).not.toContain("The buyer's record and the project's health");
  });

  it('says the buyer and project checks are missing while the project radar is pending', () => {
    const radar = { ...ready([result({})]), projectPending: true };
    const { content } = radarRecord('OP00463901', radar);
    expect(content).toContain(
      "The buyer's record and the project's health have not been checked under the current rules yet",
    );
    expect(content).toContain('not a clean result for them');
  });

  it('says a pending or unsupported radar did not check the tender, never that it is clean', () => {
    const pending = radarRecord('OP00463901', { state: 'pending' }).content;
    expect(pending).toContain('has not checked OP00463901');
    expect(pending).toContain('not a clean result');
    const unsupported = radarRecord('OP00463901', { state: 'unsupported' }).content;
    expect(unsupported).toContain('World Bank notices only');
    expect(unsupported).toContain('says nothing about risk');
  });

  it('summarises a heavily flagged tender within its budget, naming what it left out', () => {
    const long = 'x'.repeat(400);
    const many = Array.from({ length: 40 }, (_, index) =>
      result({
        ...singleBid,
        findings: singleBid.findings.map((finding) => ({
          ...finding,
          facts: { note: `${long}${String(index)}` },
        })),
      }),
    );
    const { content } = radarRecord('OP00463901', ready(many));
    expect(content.length).toBeLessThanOrEqual(RADAR_RECORD_MAX_CHARS);
    expect(content).toMatch(/…and \d+ more signals \(single bid/u);
  });

  it('reaches the model as a numbered record under the rule that keeps signals questions', () => {
    const built = buildChatRequest({
      question: 'Is there anything risky about this tender?',
      passages: [],
      records: [radarRecord('OP00463901', ready([shortPeriod]))],
      localeHint: 'en',
    });
    expect(JSON.stringify(built.request.messages)).toContain(
      '[0] (record — OP00463901 — Risk radar of this tender',
    );
    expect(CHAT_SYSTEM_PROMPT).toContain('never findings of wrongdoing');
    expect(CHAT_SYSTEM_PROMPT).toContain(
      'Present something as a risk signal only if that record lists it',
    );
  });
});
