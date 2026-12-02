import type { RadarResult, TenderRadarResponse } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { type CardCriterion, decisionCard } from './decision.js';
import { decisionRadar } from './decision-radar.js';

const met: CardCriterion = {
  id: 'c1',
  tier: 'minimum',
  isMandatory: true,
  verdict: 'satisfied',
  unknownReason: null,
};

const result = (overrides: Partial<RadarResult>): RadarResult => ({
  code: 'single_bid',
  scope: 'award',
  basis: 'rule',
  outcome: 'clear',
  severity: null,
  reason: null,
  checked: {},
  findings: [],
  ...overrides,
});

const singleBid = result({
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
          quote: 'Bidder Name: Royal Dizayn',
          highlights: ['Royal Dizayn'],
          noticeId: 'OP00412999',
          url: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00412999',
          locator: null,
          page: null,
        },
      ],
    },
  ],
});

const shortPeriod = result({
  code: 'submission_period',
  scope: 'notice',
  outcome: 'signal',
  severity: 'high',
  findings: [
    {
      kind: 'submission_period_short',
      severity: 'high',
      confidence: 'verified',
      facts: { businessDays: 4, minimum: 10 },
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
    noticesCompared: 12,
    awardsCompared: 8,
    sanctionsFetchedAt: null,
    isrDate: null,
    isrSequence: null,
    panelFetchedAt: null,
  },
});

const card = (radar: TenderRadarResponse | null, criteria: CardCriterion[] = [met]) =>
  decisionCard({ gates: [], criteria, tenderRules: null, radar: decisionRadar(radar) });

describe('decisionRadar', () => {
  it('lists high and medium signals worst first, without quotes, and counts the rest', () => {
    const info = result({
      code: 'amendment',
      scope: 'notice',
      outcome: 'signal',
      severity: 'info',
    });
    const missing = result({ code: 'isr_rating', scope: 'project', outcome: 'not_checked' });
    const radar = decisionRadar(ready([singleBid, info, shortPeriod, missing]));
    expect(radar).toMatchObject({ state: 'ready', minorSignals: 1, notChecked: 1 });
    if (radar?.state !== 'ready') {
      throw new Error('expected a ready radar');
    }
    expect(radar.signals.map((signal) => signal.code)).toEqual(['submission_period', 'single_bid']);
    expect(radar.signals[1]?.finding).toEqual({
      kind: 'single_bid',
      severity: 'medium',
      confidence: 'verified',
      facts: { winner: 'Royal Dizayn', method: 'RFB', usd: 1_200_000 },
    });
  });

  it('carries a project radar not computed under the current rules as pending', () => {
    expect(decisionRadar(ready([shortPeriod]))).toMatchObject({ projectPending: false });
    const notice = { ...ready([shortPeriod]), projectPending: true };
    expect(decisionRadar(notice)).toMatchObject({ state: 'ready', projectPending: true });
  });

  it('keeps pending and unsupported as they are, and an unread radar as null', () => {
    expect(decisionRadar({ state: 'pending' })).toEqual({ state: 'pending' });
    expect(decisionRadar({ state: 'unsupported' })).toEqual({ state: 'unsupported' });
    expect(decisionRadar(null)).toBeNull();
  });
});

describe('decisionCard with the radar', () => {
  it('turns "submit" into "ask first" on a high signal, and says the radar is why', () => {
    const decision = card(ready([shortPeriod]));
    expect(decision.recommendation).toBe('clarify');
    expect(decision.radar).toMatchObject({ state: 'ready', holdsSubmit: true });
  });

  it('leaves advice that already asks something of the firm as it is', () => {
    const failed: CardCriterion = { ...met, verdict: 'failed' };
    const decision = card(ready([shortPeriod]), [failed]);
    expect(decision.recommendation).toBe('consider_jv');
    expect(decision.radar).toMatchObject({ state: 'ready', holdsSubmit: false });
  });

  it('submits when the radar ran and raised nothing high or medium', () => {
    const quiet = result({ code: 'deadline_text', scope: 'notice', basis: 'fact' });
    const low = result({
      code: 'reference_text',
      scope: 'notice',
      outcome: 'signal',
      severity: 'low',
    });
    const decision = card(ready([quiet, low]));
    expect(decision.recommendation).toBe('submit');
    expect(decision.radar).toMatchObject({ signals: [], minorSignals: 1, holdsSubmit: false });
  });

  it('never reads a pending, unsupported or unread radar as clean or as a reason', () => {
    for (const radar of [{ state: 'pending' } as const, { state: 'unsupported' } as const]) {
      const decision = card(radar);
      expect(decision.recommendation).toBe('submit');
      expect(decision.radar).toEqual(radar);
    }
    expect(card(null).radar).toBeNull();
  });
});
