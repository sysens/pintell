import type { ExpressionNode, RecordFilter, VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { singleBid } from './bid.js';
import type { EvaluationContext } from './evaluate.js';
import { type EvaluableRequirement, evaluateRequirement } from './requirement.js';
import { similarityKey } from './similarity-key.js';
import { similarityCandidates } from './similarity.js';

const M3: EvaluationContext = {
  fx: null,
  requireEvidence: true,
  strictValueBasis: true,
  referenceYear: 2026,
};

const usd = (amount: number) => ({ amount, currency: 'USD' });

// "PM experience in water supply or sewerage, consulting budget of USD 5 million or more."
const where: RecordFilter[] = [
  { field: 'services', op: '==', value: 'project_management' },
  { field: 'consulting_value', op: '>=', value: usd(5_000_000) },
];
const expression: ExpressionNode = {
  kind: 'count',
  entity: 'contracts',
  op: '>=',
  value: 1,
  where,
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
    expect(candidates[0]?.fingerprint).toBe(similarityKey(where, piu));
  });
});

describe('a similarity judgement in a verdict', () => {
  it('leaves the open question as similarity, never a refusal', () => {
    const result = evaluateRequirement(criterion(), singleBid(profile), M3);
    expect(result.verdict).toBe('unknown');
    expect(result.unknownReason).toBe('similarity_undecided');
  });

  it('settles it for the record a reader judged similar, for this criterion only', () => {
    const judged = criterion(new Set([similarityKey(where, piu)]));
    expect(evaluateRequirement(judged, singleBid(profile), M3).verdict).toBe('satisfied');
    expect(evaluateRequirement(criterion(), singleBid(profile), M3).verdict).toBe('unknown');
  });

  it('asks again when the subject changes, not when an amount does', () => {
    const retitled = { ...piu, title: 'PIU support, Navoi water supply' };
    expect(similarityKey(where, retitled)).not.toBe(similarityKey(where, piu));
    const repriced = { ...piu, consulting_value: usd(7_000_000) };
    expect(similarityKey(where, repriced)).toBe(similarityKey(where, piu));
  });

  it('never lets a judgement count against the firm under "at most"', () => {
    const atMost: ExpressionNode = { ...expression, op: '<=', value: 0 };
    const judged: EvaluableRequirement = {
      ...criterion(new Set([similarityKey(where, piu)])),
      expression: atMost,
    };
    expect(evaluateRequirement(judged, singleBid(profile), M3).verdict).not.toBe('failed');
    expect(similarityCandidates(atMost, profile, M3)).toEqual([]);
  });
});
