import { assessmentSchema, type RadarResult, type TenderRadarResponse } from '@pintell/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import { silentLog } from '../../common/logging/log-sink.js';
import { RecordingAudit } from '../member/testing/stubs.js';
import { FixedRadar } from '../radar/testing/radar-fakes.js';
import { AssessmentService } from './assessment.service.js';
import {
  contextService,
  FakeRequirements,
  FakeScores,
  FakeVendors,
  NOTICE,
  requirement,
  vendor,
} from './testing/compliance-fakes.js';
import { FakeKeyLabels } from './testing/key-labels-fake.js';

const signal = (overrides: Partial<RadarResult> = {}): RadarResult => ({
  code: 'submission_period',
  scope: 'notice',
  basis: 'rule',
  outcome: 'signal',
  severity: 'high',
  reason: null,
  checked: {},
  findings: [
    {
      kind: 'submission_period_short',
      severity: 'high',
      confidence: 'verified',
      facts: { businessDays: 4, minimum: 10 },
      evidence: [],
    },
  ],
  ...overrides,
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

/** The assessment's card, parsed as a client parses it. */
describe('the decision card reads the risk radar', () => {
  let radar: FixedRadar;
  let assessments: AssessmentService;

  const decision = async () => {
    const parsed = assessmentSchema.parse(
      await assessments.assess('org_1', NOTICE.id, 'en', { jointVenture: false }),
    );
    expect(radar.asked).toEqual([NOTICE.id]);
    return parsed.decision;
  };

  beforeEach(() => {
    const requirements = new FakeRequirements();
    const vendors = new FakeVendors();
    vendors.stored = vendor({
      scalars: {
        annual_turnover_avg: { amount: 9_000_000, currency: 'USD' },
        country_of_incorporation: 'Uzbekistan',
        working_languages: ['en'],
        not_debarred: true,
      },
      collections: {},
      evidence: { annual_turnover_avg: ['doc-statements'], country_of_incorporation: ['doc-reg'] },
    });
    requirements.rows = [requirement()];
    radar = new FixedRadar();
    assessments = new AssessmentService(
      contextService(requirements, vendors),
      vendors,
      new FakeScores(),
      new FakeKeyLabels(),
      radar,
      new RecordingAudit(),
      silentLog,
    );
  });

  it('asks the buyer first when a high signal stands where the advice would be to submit', async () => {
    radar.response = ready([signal()]);
    const card = await decision();
    expect(card?.recommendation).toBe('clarify');
    expect(card?.radar).toMatchObject({
      state: 'ready',
      holdsSubmit: true,
      signals: [{ code: 'submission_period', severity: 'high', findings: 1 }],
    });
  });

  it('submits when the radar ran and raised nothing high or medium', async () => {
    radar.response = ready([signal({ outcome: 'clear', severity: null, findings: [] })]);
    const card = await decision();
    expect(card?.recommendation).toBe('submit');
    expect(card?.radar).toMatchObject({ state: 'ready', signals: [], holdsSubmit: false });
  });

  it('says pending rather than clean while the radar has not run under the current rules', async () => {
    radar.response = { state: 'pending' };
    const card = await decision();
    expect(card?.recommendation).toBe('submit');
    expect(card?.radar).toEqual({ state: 'pending' });
  });

  it('keeps the assessment when the radar cannot be read, and says it was not read', async () => {
    radar.failing = true;
    const card = await decision();
    expect(card?.recommendation).toBe('submit');
    expect(card?.radar).toBeNull();
  });
});
