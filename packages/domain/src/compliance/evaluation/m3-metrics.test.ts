import type { ExpressionNode, VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  extractionMetrics,
  type GoldCase,
  type GoldCriterion,
  goldVerdicts,
  M3_TARGETS,
  verdictMetrics,
} from './m3-metrics.js';

const usd = (amount: number) => ({ amount, currency: 'USD' });

const criterion = (
  id: string,
  expression: ExpressionNode,
  overrides: Partial<GoldCriterion> = {},
): GoldCriterion => ({
  id,
  tier: 'minimum',
  semantic: false,
  requirement: { key: id, expression, appliesTo: 'single', isMandatory: true },
  ...overrides,
});

const turnover = criterion('c5', {
  kind: 'scalar',
  key: 'annual_turnover_avg',
  op: '>=',
  value: usd(5_000_000),
});
const pm = criterion(
  'c4',
  {
    kind: 'exists',
    entity: 'contracts',
    where: [{ field: 'services', op: '==', value: 'project_management' }],
  },
  { semantic: true },
);

const strong: VendorCapability = {
  scalars: { annual_turnover_avg: usd(9_000_000) },
  collections: { contracts: [{ services: ['project_management'], evidence_ids: ['d1'] }] },
  evidence: { annual_turnover_avg: ['d2'] },
};
const weak: VendorCapability = {
  scalars: { annual_turnover_avg: usd(2_100_000) },
  collections: { contracts: [{ services: ['piu_support'], evidence_ids: ['d3'] }] },
  evidence: { annual_turnover_avg: ['d4'] },
};

const bukhara: GoldCase = {
  id: 'bukhara-wss',
  referenceYear: 2022,
  criteria: [turnover, pm],
  profiles: { strong, weak },
  expected: {
    strong: { c5: 'satisfied', c4: 'satisfied' },
    // The reader leaves PIU support open: the record does not show PM services.
    weak: { c5: 'failed', c4: 'unknown' },
  },
};

describe('goldVerdicts and verdictMetrics', () => {
  it('agrees with the reader on the worked example, with no false pass', () => {
    const metrics = verdictMetrics(goldVerdicts(bukhara));
    expect(metrics).toMatchObject({
      total: 4,
      agreement: 1,
      gateFalsePass: 0,
      semanticFalseFail: 0,
      unknownShare: 0.25,
    });
    expect(metrics.gateFalsePass).toBeLessThanOrEqual(M3_TARGETS.gateFalsePass);
  });

  it('names the pair behind a false pass when the reader disagrees', () => {
    const disputed: GoldCase = {
      ...bukhara,
      expected: { ...bukhara.expected, strong: { c5: 'unknown', c4: 'satisfied' } },
    };
    const metrics = verdictMetrics(goldVerdicts(disputed));
    expect(metrics.falsePasses.map((row) => [row.profile, row.criterionId])).toEqual([
      ['strong', 'c5'],
    ]);
  });
});

describe('extractionMetrics', () => {
  it('measures gate recall and precision by key', () => {
    expect(
      extractionMetrics(
        [
          { key: 'not_debarred', tier: 'gate' },
          { key: 'legal_registration', tier: 'gate' },
          { key: 'annual_turnover_avg', tier: 'minimum' },
        ],
        [
          { key: 'not_debarred', tier: 'gate' },
          { key: 'annual_turnover_avg', tier: 'minimum' },
          { key: 'other:site_visit', tier: null },
        ],
      ),
    ).toEqual({ gateRecall: 0.5, precision: 2 / 3 });
  });
});
