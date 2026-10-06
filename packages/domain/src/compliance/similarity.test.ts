import type { ExpressionNode, VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { singleBid } from './bid.js';
import type { EvaluationContext } from './evaluate.js';
import { type EvaluableRequirement, evaluateRequirement } from './requirement.js';
import { recordFingerprint } from './similarity-key.js';
import { similarityCandidates } from './similarity.js';

const M3: EvaluationContext = {
  fx: null,
  requireEvidence: true,
  strictValueBasis: true,
  referenceYear: 2026,
};

const usd = (amount: number) => ({ amount, currency: 'USD' });

// "PM experience in water supply or sewerage, consulting budget of USD 5 million or more."
const expression: ExpressionNode = {
  kind: 'count',
  entity: 'contracts',
  op: '>=',
  value: 1,
  where: [
    { field: 'services', op: '==', value: 'project_management' },
    { field: 'consulting_value', op: '>=', value: usd(5_000_000) },
  ],
};

const piu = {
  title: 'PIU support, Samarkand water supply',
  services: ['piu_support'],
  consulting_value: usd(6_500_000),
  evidence_ids: ['d1'],
};
const small = {
  title: 'Project management, Bukhara sewerage',
  services: ['project_management'],
  consulting_value: usd(3_000_000),
  evidence_ids: ['d2'],
};
const profile: VendorCapability = { scalars: {}, collections: { contracts: [piu, small] } };

const criterion = (similarRecords?: ReadonlySet<string>): EvaluableRequirement => ({
  key: 'similar_contracts_count',
  expression,
  appliesTo: 'single',
  isMandatory: true,
  similarRecords,
});

describe('similarityCandidates', () => {
  it('offers only the records the numbers already admit', () => {
    const candidates = similarityCandidates(expression, profile, M3);
    expect(candidates.map((candidate) => candidate.record)).toEqual([piu]);
    expect(candidates[0]?.fingerprint).toBe(recordFingerprint(piu));
  });
});

describe('a similarity judgement in a verdict', () => {
  it('leaves the open question as similarity, never a refusal', () => {
    const result = evaluateRequirement(criterion(), singleBid(profile), M3);
    expect(result.verdict).toBe('unknown');
    expect(result.unknownReason).toBe('similarity_undecided');
  });

  it('settles it for the record a reader judged similar, for this criterion only', () => {
    const judged = criterion(new Set([recordFingerprint(piu)]));
    expect(evaluateRequirement(judged, singleBid(profile), M3).verdict).toBe('satisfied');
    expect(evaluateRequirement(criterion(), singleBid(profile), M3).verdict).toBe('unknown');
  });

  it('forgets a judgement once the record changes', () => {
    const edited = { ...piu, title: 'PIU support, Navoi water supply' };
    expect(recordFingerprint(edited)).not.toBe(recordFingerprint(piu));
  });
});
