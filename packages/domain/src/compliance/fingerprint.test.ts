import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { criterionFingerprint } from './fingerprint.js';
import { offVocabularyNames, profileVocabulary } from './vocabulary.js';

const contracts = (value: number, label?: string): ExpressionNode => ({
  kind: 'count',
  entity: 'contracts',
  op: '>=',
  value,
  where: [
    { field: 'completed_year', op: '>=', value: 2016 },
    { field: 'value', op: '>=', value: { amount: 5_000_000, currency: 'usd' } },
  ],
  ...(label === undefined ? {} : { label }),
});

describe('criterionFingerprint', () => {
  it('ignores labels, filter order, child order and currency case', () => {
    const first: ExpressionNode = {
      kind: 'any',
      label: 'Similar contracts',
      children: [contracts(2, 'Two contracts'), contracts(1)],
    };
    const reordered: ExpressionNode = {
      kind: 'any',
      children: [
        contracts(1),
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 2,
          where: [
            { field: 'value', op: '>=', value: { amount: 5_000_000, currency: 'USD' } },
            { field: 'completed_year', op: '>=', value: 2016 },
          ],
        },
      ],
    };
    expect(criterionFingerprint('similar_contracts_count', first)).toBe(
      criterionFingerprint('similar_contracts_count', reordered),
    );
  });

  it('changes with anything a verdict could see', () => {
    const base = criterionFingerprint('similar_contracts_count', contracts(2));
    expect(criterionFingerprint('similar_contracts_count', contracts(3))).not.toBe(base);
    expect(criterionFingerprint('specific_experience', contracts(2))).not.toBe(base);
  });
});

describe('offVocabularyNames', () => {
  const vocabulary = profileVocabulary(
    [{ key: 'annual_turnover_avg' }],
    [{ entity: 'contracts', fields: [{ key: 'value' }] }],
  );

  it('names what no profile field holds, and nothing a profile can answer', () => {
    const tree: ExpressionNode = {
      kind: 'all',
      children: [
        { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: 1 },
        { kind: 'scalar', key: 'site_visit', op: '==', value: true },
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 1,
          where: [{ field: 'sector', op: '==', value: 'roads' }],
        },
        { kind: 'exists', entity: 'vehicles' },
      ],
    };
    expect(offVocabularyNames(tree, vocabulary)).toEqual([
      'site_visit',
      'contracts.sector',
      'vehicles',
    ]);
  });
});
