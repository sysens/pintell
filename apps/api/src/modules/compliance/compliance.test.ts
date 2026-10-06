import { assessmentSchema, matchScoreSchema, tenderRequirementsSchema } from '@pintell/contracts';
import { PgDialect } from 'drizzle-orm/pg-core';
import { requirements as requirementsTable } from '@pintell/db/schema';
import { beforeEach, describe, expect, it } from 'vitest';

import type { Principal } from '../../common/auth/principal.js';
import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { RecordingAudit } from '../member/testing/stubs.js';
import { AssessmentService } from './assessment.service.js';
import { MatchService } from './match.service.js';
import { describeIn } from './requirement-view.js';
import { ownedBy } from './requirements.repository.js';
import { RequirementsService } from './requirements.service.js';
import {
  contextService,
  FakeRequirements,
  FakeScores,
  FakeSummaries,
  FakeVendors,
  NOTICE,
  requirement,
  vendor,
} from './testing/compliance-fakes.js';
import { visibleRequirements } from './visible-requirements.js';

const principal: Principal = {
  userId: 'user_1',
  sessionId: 'sess_1',
  organizationId: 'org_1',
  organizationRole: 'member',
};
const client = { ip: '203.0.113.9', userAgent: 'vitest' };
const ISO = '22222222-2222-4222-8222-222222222222';
const PRIVATE = '33333333-3333-4333-8333-333333333333';

const RULES = { rfpInTor: true };

describe('visible requirements', () => {
  it('shows only verified, unrejected rows and counts everything withheld', () => {
    const selection = visibleRequirements(
      [
        requirement(),
        requirement({ id: 'a', key: 'bid_security', grounding: 'not_found' }),
        requirement({ id: 'b', key: 'liquid_assets', grounding: 'unchecked' }),
        requirement({ id: 'c', key: 'not_debarred', reviewStatus: 'rejected' }),
        // An older restatement of the turnover criterion.
        requirement({ id: 'd', layer: 'L1', runCreatedAt: new Date('2026-01-01T00:00:00Z') }),
        requirement({ id: 'e', key: 'equipment', grounding: 'value_mismatch' }),
      ],
      RULES,
    );
    expect(selection.rows.map((row) => row.id)).toEqual(['11111111-1111-4111-8111-111111111111']);
    expect(selection.excluded).toEqual({
      notFound: 2,
      superseded: 1,
      rejected: 1,
      valueMismatch: 1,
    });
  });

  it('never lets a rejected or unverified row hide an older verified one', () => {
    const selection = visibleRequirements(
      [
        requirement({ id: 'old', runCreatedAt: new Date('2026-01-01T00:00:00Z') }),
        requirement({ id: 'new-rejected', reviewStatus: 'rejected' }),
        requirement({ id: 'new-unverified', grounding: 'not_found' }),
      ],
      RULES,
    );
    expect(selection.rows.map((row) => row.id)).toEqual(['old']);
  });

  it('withholds a stored expression the schema no longer accepts', () => {
    const broken = requirement({ id: 'broken', key: 'liquid_assets' });
    const selection = visibleRequirements(
      [{ ...broken, expression: { kind: 'all', children: [] } }],
      RULES,
    );
    expect(selection.rows).toEqual([]);
    expect(selection.excluded.notFound).toBe(1);
  });

  it('renders the expression in the reader language with the same tokens', () => {
    const expression = { kind: 'exists', entity: 'contracts', label: 'Similar contract' } as const;
    expect(describeIn(expression, 'en')).toBe('at least one Similar contract');
    expect(describeIn(expression, 'uz')).toBe('kamida bitta Similar contract');
    expect(describeIn(expression, 'ru')).toBe('хотя бы один Similar contract');
  });

  it('scopes extracted rows to public sources and the reader organization', () => {
    const query = new PgDialect({ casing: 'snake_case' }).sqlToQuery(
      ownedBy(requirementsTable.ownerOrganizationId, 'org_1'),
    );
    expect(query.sql).toContain('"owner_organization_id" is null or');
    expect(query.params).toEqual(['org_1']);
  });
});

describe('compliance services', () => {
  let requirements: FakeRequirements;
  let vendors: FakeVendors;
  let scores: FakeScores;
  let audit: RecordingAudit;
  let assessments: AssessmentService;

  beforeEach(() => {
    requirements = new FakeRequirements();
    vendors = new FakeVendors();
    scores = new FakeScores();
    audit = new RecordingAudit();
    vendors.stored = vendor({
      scalars: { annual_turnover_avg: { amount: 2_000_000, currency: 'USD' } },
      collections: {},
      // Proven by the audited statements: a claimed figure alone would leave it open.
      evidence: { annual_turnover_avg: ['doc-statements'] },
    });
    requirements.rows = [
      requirement(),
      requirement({
        id: ISO,
        key: 'quality_certification',
        label: 'ISO 9001',
        labelUz: '',
        labelRu: 'ISO 9001',
        importance: 'medium',
        isMandatory: false,
        expression: { kind: 'scalar', key: 'iso_9001', op: '==', value: true, label: 'ISO 9001' },
      }),
      requirement({ id: PRIVATE, key: 'liquid_assets', ownerOrganizationId: 'org_other' }),
    ];
    assessments = new AssessmentService(
      contextService(requirements, vendors),
      vendors,
      scores,
      audit,
      silentLog,
    );
  });

  it('lists requirements grouped, localized and without another organization private rows', async () => {
    const service = new RequirementsService(
      contextService(requirements, vendors),
      requirements,
      new FakeSummaries(),
      { rfpInTorCompliance: true },
    );
    const listed = tenderRequirementsSchema.parse(await service.list('org_1', NOTICE.id, 'ru'));
    expect(listed.groups.map((group) => group.group)).toEqual(['financial', 'quality']);
    expect(listed.groups.flatMap((group) => group.requirements.map((row) => row.id))).not.toContain(
      PRIVATE,
    );
    expect(requirements.scopedTo).toEqual(['org_1']);
    expect(listed.groups[1]?.requirements[0]?.labels.uz).toBe('');
  });

  it('sections each row by where it was read, and hides RFP rows while the switch is off', async () => {
    requirements.rows = [
      requirement({ id: 'body', key: 'annual_turnover_avg' }),
      requirement({ id: 'tor', key: 'key_experts', sourceDocumentId: 'd1', sourceKind: 'tor' }),
      requirement({
        id: 'rfp',
        key: 'specific_experience',
        sourceDocumentId: 'd2',
        sourceKind: 'rfp_section',
      }),
    ];
    requirements.heldKinds = ['rfp_section'];
    const list = async (rfpInTorCompliance: boolean) =>
      tenderRequirementsSchema.parse(
        await new RequirementsService(
          contextService(requirements, vendors),
          requirements,
          new FakeSummaries(),
          { rfpInTorCompliance },
        ).list('org_1', NOTICE.id, 'en'),
      );
    const sections = (listed: Awaited<ReturnType<typeof list>>) =>
      Object.fromEntries(
        listed.groups.flatMap((group) => group.requirements.map((row) => [row.id, row.section])),
      );

    const on = await list(true);
    expect(sections(on)).toEqual({ body: 'notice', tor: 'tor', rfp: 'tor' });
    expect(on).toMatchObject({ torSource: 'document', rfpInTor: true });
    const off = await list(false);
    expect(sections(off)).toEqual({ body: 'notice', tor: 'tor' });
    expect(off).toMatchObject({ torSource: null, rfpInTor: false });
    // A ToR the bank's own form carries (ADB's ToR tab) is held without a file.
    requirements.notices.set(NOTICE.id, { ...NOTICE, torInForm: true });
    expect(await list(false)).toMatchObject({ torSource: 'form' });
  });

  it('assesses the saved profile, keeps unknowns unknown and caches the score', async () => {
    const result = assessmentSchema.parse(
      await assessments.assess('org_1', NOTICE.id, 'en', { jointVenture: false }),
    );
    const rows = result.groups.flatMap((group) => group.requirements);
    expect(rows.map((row) => [row.key, row.verdict])).toEqual([
      ['annual_turnover_avg', 'satisfied'],
      ['quality_certification', 'unknown'],
    ]);
    const iso = rows[1];
    expect(iso?.unknownReason).toBe('missing_value');
    expect(iso?.missing).toEqual([
      { kind: 'scalar', key: 'iso_9001', label: 'ISO 9001', unit: null },
    ]);
    expect(result.status).toBe('eligible');
    expect(result.hardEligibilityPass).toBe(true);
    expect(result.profileUpdatedAt).toBe('2026-08-01T00:00:00.000Z');
    expect(result.profileName).toBe('Acme Consulting');
    expect(scores.compliance).toHaveLength(1);
  });

  it('never caches a what-if assessment', async () => {
    const result = await assessments.assess('org_1', NOTICE.id, 'en', {
      jointVenture: false,
      capability: { scalars: {}, collections: {} },
    });
    expect(result.profileUpdatedAt).toBeNull();
    expect(result.hardEligibilityPass).toBeNull();
    expect(scores.compliance).toHaveLength(0);
  });

  it('reads a joint venture of the saved profile and the proposed partner', async () => {
    const result = await assessments.assess('org_1', NOTICE.id, 'en', {
      jointVenture: true,
      capability: { scalars: { iso_9001: true }, collections: {} },
    });
    expect(result.isJointVenture).toBe(true);
  });

  it('stores declarations, audits them and answers with the recomputed verdicts', async () => {
    const result = await assessments.declare(
      principal,
      'org_1',
      NOTICE.id,
      'en',
      { declarations: [{ requirementId: ISO, answer: 'yes' }], jointVenture: false },
      client,
    );
    const iso = result.groups.flatMap((group) => group.requirements).find((row) => row.id === ISO);
    expect(iso).toMatchObject({
      verdict: 'satisfied',
      engineVerdict: 'unknown',
      decidedBy: 'declaration',
    });
    expect(result.declarations).toEqual([
      { requirementId: ISO, answer: 'yes', updatedAt: '2026-09-20T00:00:00.000Z' },
    ]);
    expect(audit.entries[0]).toMatchObject({
      action: 'compliance.declarations_update',
      organizationId: 'org_1',
      metadata: { answered: 1, withdrawn: 0 },
    });
  });

  it('refuses answers to rows the organization is not shown', async () => {
    const refused = assessments.declare(
      principal,
      'org_1',
      NOTICE.id,
      'en',
      { declarations: [{ requirementId: PRIVATE, answer: 'yes' }], jointVenture: false },
      client,
    );
    await expect(refused).rejects.toMatchObject({
      code: 'invalid',
      status: 400,
      fields: [{ path: 'declarations.0.requirementId', code: 'not_found' }],
    });
    expect(vendors.writes).toEqual([]);
    expect(audit.entries).toEqual([]);
  });

  it('answers 404 for an unknown notice and 403 without an organization profile', async () => {
    await expect(
      assessments.assess('org_1', 'OP404', 'en', { jointVenture: false }),
    ).rejects.toMatchObject({
      code: 'not_found',
    });
    vendors.stored = null;
    await expect(
      assessments.assess('org_1', NOTICE.id, 'en', { jointVenture: false }),
    ).rejects.toBeInstanceOf(AppError);
  });

  it('scores the match with coverage and caches both scores', async () => {
    const matches = new MatchService(contextService(requirements, vendors), scores, silentLog);
    const score = matchScoreSchema.parse(await matches.match('org_1', NOTICE.id));
    expect(score.noticeId).toBe(NOTICE.id);
    expect(score.coverage).toBeGreaterThan(0);
    expect(score.breakdown.sector.score).not.toBeNull();
    expect(scores.matches[0]?.scorerVersion).toBe(1);
    expect(scores.compliance).toHaveLength(1);
  });
});
