import { assessmentSchema } from '@pintell/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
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

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'member',
};
const client = { ip: '203.0.113.9', userAgent: 'vitest' };
const TURNOVER_ROW = '11111111-1111-4111-8111-111111111111';
const ISO_ROW = '22222222-2222-4222-8222-222222222222';
const ISO_CRITERION = 'criterion-iso-9001';

const iso = (id = ISO_ROW) =>
  requirement({
    id,
    criterionId: ISO_CRITERION,
    key: 'quality_certification',
    importance: 'medium',
    isMandatory: false,
    expression: { kind: 'scalar', key: 'iso_9001', op: '==', value: true, label: 'ISO 9001' },
  });

describe('declarations', () => {
  let requirements: FakeRequirements;
  let vendors: FakeVendors;
  let scores: FakeScores;
  let assessments: AssessmentService;

  beforeEach(() => {
    requirements = new FakeRequirements();
    vendors = new FakeVendors();
    scores = new FakeScores();
    vendors.stored = vendor({
      scalars: { annual_turnover_avg: { amount: 500_000, currency: 'USD' } },
      collections: {},
    });
    requirements.rows = [requirement(), iso()];
    assessments = new AssessmentService(
      contextService(requirements, vendors),
      vendors,
      scores,
      new FakeKeyLabels(),
      new FixedRadar(),
      new RecordingAudit(),
      silentLog,
    );
  });

  const declare = (requirementId: string, answer: 'yes' | 'no') =>
    assessments.declare(
      principal,
      'org_1',
      NOTICE.id,
      'en',
      { declarations: [{ requirementId, answer }], jointVenture: false },
      client,
    );
  const row = (result: Awaited<ReturnType<typeof declare>>, id: string) =>
    result.groups.flatMap((group) => group.requirements).find((entry) => entry.id === id);

  it('files an answer under the criterion, so a re-read of the tender keeps it', async () => {
    await declare(ISO_ROW, 'yes');
    expect(vendors.writes[0]?.[0]).toMatchObject({ criterionId: ISO_CRITERION });
    // The extraction ran again: a new row, the same criterion.
    const reread = '44444444-4444-4444-8444-444444444444';
    requirements.rows = [requirement(), iso(reread)];
    const result = assessmentSchema.parse(
      await assessments.assess('org_1', NOTICE.id, 'en', { jointVenture: false }),
    );
    expect(row(result, reread)).toMatchObject({
      verdict: 'satisfied',
      decidedBy: 'declaration',
      declaration: 'yes',
    });
    expect(result.declarations.map((entry) => entry.requirementId)).toEqual([reread]);
    expect(result.selfDeclared).toBe(true);
  });

  it('never lets a yes overrule a turnover the profile shows is short, and reports the conflict', async () => {
    const result = assessmentSchema.parse(await declare(TURNOVER_ROW, 'yes'));
    expect(row(result, TURNOVER_ROW)).toMatchObject({
      verdict: 'failed',
      engineVerdict: 'failed',
      decidedBy: 'engine',
      declaration: 'yes',
      conflict: true,
    });
    expect([result.status, result.counts.conflicts, result.selfDeclared]).toEqual([
      'blocked',
      1,
      false,
    ]);
    expect(scores.compliance.at(-1)).toMatchObject({ status: 'blocked', selfDeclared: false });
  });

  it('shows a row awaiting review without letting it decide anything', async () => {
    requirements.rows = [requirement({ reviewStatus: 'pending', confidence: 0.4 }), iso()];
    const result = assessmentSchema.parse(
      await assessments.assess('org_1', NOTICE.id, 'en', { jointVenture: false }),
    );
    expect(row(result, TURNOVER_ROW)).toMatchObject({
      verdict: 'failed',
      standing: 'awaiting_review',
    });
    expect([result.status, result.counts.awaitingReview, result.counts.total]).toEqual([
      'eligible',
      1,
      1,
    ]);
  });

  it("exempts a sole expert from a firm's turnover on a notice for individual consultants", async () => {
    requirements.notices.set(NOTICE.id, { ...NOTICE, audience: 'individual' });
    vendors.stored = vendor({ scalars: {}, collections: {} }, { kind: 'individual' });
    const result = assessmentSchema.parse(
      await assessments.assess('org_1', NOTICE.id, 'en', { jointVenture: false }),
    );
    expect(row(result, TURNOVER_ROW)).toMatchObject({
      standing: 'not_applicable',
      notApplicableReason: 'firm_only',
    });
    expect(result.counts.notApplicable).toBe(1);
  });
});
