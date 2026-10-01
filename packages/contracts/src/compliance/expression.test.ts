import { describe, expect, it } from 'vitest';

import { expressionNodeSchema } from './expression.js';
import { requirementKeySchema } from './requirement-keys.js';

describe('expressionNodeSchema', () => {
  it('accepts a nested tree with money and record filters', () => {
    const parsed = expressionNodeSchema.safeParse({
      kind: 'all',
      children: [
        {
          kind: 'scalar',
          key: 'annual_turnover_avg',
          op: '>=',
          value: { amount: 5_000_000, currency: 'usd' },
        },
        {
          kind: 'count',
          entity: 'contracts',
          op: '>=',
          value: 3,
          where: [{ field: 'completed_year', op: '>=', value: 2020 }],
        },
        { kind: 'not', child: { kind: 'exists', entity: 'debarments' } },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.kind === 'all') {
      const first = parsed.data.children[0];
      expect(first?.kind === 'scalar' && first.value).toEqual({
        amount: 5_000_000,
        currency: 'USD',
      });
    }
  });

  it('rejects unknown node kinds and empty groups', () => {
    expect(expressionNodeSchema.safeParse({ kind: 'maybe' }).success).toBe(false);
    expect(expressionNodeSchema.safeParse({ kind: 'any', children: [] }).success).toBe(false);
  });
});

describe('requirementKeySchema', () => {
  it('accepts canonical, runtime vocabulary and namespaced keys only', () => {
    expect(requirementKeySchema.safeParse('annual_turnover_avg').success).toBe(true);
    expect(requirementKeySchema.safeParse('site_visit_certificate').success).toBe(true);
    expect(requirementKeySchema.safeParse('other:site_visit_certificate').success).toBe(true);
    expect(requirementKeySchema.safeParse('Turnover').success).toBe(false);
    expect(requirementKeySchema.safeParse('other:Bad Key').success).toBe(false);
  });
});
