import { expressionNodeSchema, type ExpressionNode } from '@pintell/contracts';
import { describe as suite, expect, it } from 'vitest';

import { describe } from './describe.js';

/** Parses through the shared schema first, as a stored row would be. */
function described(payload: ExpressionNode): string {
  return describe(expressionNodeSchema.parse(payload)).text;
}

suite('scalar', () => {
  it('reads a threshold as a comparison with its unit', () => {
    expect(
      described({
        kind: 'scalar',
        key: 'annual_turnover_avg',
        op: '>=',
        value: 5000000,
        unit: 'USD',
        label: 'Average annual turnover',
      }),
    ).toBe('Average annual turnover ≥ 5 000 000 USD');
  });

  it('reads money the same way as a number with a currency unit', () => {
    expect(
      described({
        kind: 'scalar',
        key: 'annual_turnover_avg',
        op: '>=',
        value: { amount: 5000000, currency: 'usd' },
        label: 'Average annual turnover',
      }),
    ).toBe('Average annual turnover ≥ 5 000 000 USD');
  });

  it('falls back to the key without a label', () => {
    expect(described({ kind: 'scalar', key: 'staff', op: '>=', value: 25 })).toBe('staff ≥ 25');
  });

  it('reads a boolean as a word', () => {
    expect(described({ kind: 'scalar', key: 'is_jv', op: '==', value: true })).toBe('is_jv = yes');
  });

  it('keeps a fraction', () => {
    expect(described({ kind: 'scalar', key: 'ratio', op: '>=', value: 1.5 })).toBe('ratio ≥ 1.5');
    expect(described({ kind: 'scalar', key: 'ratio', op: '!=', value: 12345.67 })).toBe(
      'ratio ≠ 12 345.67',
    );
  });
});

suite('number formatting', () => {
  it('groups a large amount so the magnitude is readable', () => {
    expect(described({ kind: 'scalar', key: 't', op: '>=', value: 50000000 })).toBe(
      't ≥ 50 000 000',
    );
  });

  it('does not group a year', () => {
    expect(
      described({
        kind: 'count',
        entity: 'similar_contracts',
        op: '>=',
        value: 2,
        where: [{ field: 'year', op: '>=', value: 2019 }],
      }),
    ).toBe('similar_contracts: count ≥ 2 where year ≥ 2019');
  });
});

suite('trees', () => {
  it('states a count with its threshold and conditions', () => {
    expect(
      described({
        kind: 'count',
        entity: 'similar_contracts',
        op: '>=',
        value: 2,
        where: [
          { field: 'value', op: '>=', value: 1500000 },
          { field: 'year', op: '>=', value: 2019 },
        ],
        label: 'Similar contracts',
      }),
    ).toBe('Similar contracts: count ≥ 2 where value ≥ 1 500 000, year ≥ 2019');
  });

  it('reads exists as "at least one", because that is what it evaluates as', () => {
    expect(
      described({
        kind: 'exists',
        entity: 'certificates',
        where: [{ field: 'name', op: '==', value: 'ISO 9001' }],
      }),
    ).toBe('at least one certificates where name = ISO 9001');
  });

  it('parenthesises nesting so "and" and "or" cannot be misread', () => {
    expect(
      described({
        kind: 'all',
        children: [
          { kind: 'scalar', key: 'liquid_assets', op: '>=', value: 750000 },
          {
            kind: 'any',
            children: [
              { kind: 'scalar', key: 'years', op: '>=', value: 5 },
              { kind: 'count', entity: 'projects', op: '>', value: 10 },
            ],
          },
        ],
      }),
    ).toBe('(liquid_assets ≥ 750 000) and ((years ≥ 5) or (projects: count > 10))');
  });

  it('says so for a negation, and lets a label stand for a group', () => {
    expect(described({ kind: 'not', child: { kind: 'exists', entity: 'debarments' } })).toBe(
      'not: at least one debarments',
    );
    expect(
      described({
        kind: 'any',
        label: 'Experience',
        children: [{ kind: 'scalar', key: 'a', op: '<', value: 1 }],
      }),
    ).toBe('Experience: (a < 1)');
  });
});

suite('malformed', () => {
  it('leaves refusing unknown kinds and empty groups to the schema', () => {
    expect(expressionNodeSchema.safeParse({ kind: 'teleport', key: 'x' }).success).toBe(false);
    expect(expressionNodeSchema.safeParse({ kind: 'all', children: [] }).success).toBe(false);
  });

  it('still renders a group emptied in code — a blank cell would read as "no requirement"', () => {
    expect(describe({ kind: 'all', children: [] }).text).toBe('(and: nothing)');
    expect(describe({ kind: 'any', children: [], label: 'Experience' }).text).toBe('Experience');
  });
});

suite('tokens', () => {
  it('marks what to translate, what to format and what to show as written', () => {
    const { tokens } = describe({
      kind: 'count',
      entity: 'contracts',
      op: '>=',
      value: 2,
      where: [{ field: 'value', op: '>=', value: { amount: 5000000, currency: 'USD' } }],
    });
    expect(
      tokens.filter((token) => token.type === 'keyword').map((token) => token.keyword),
    ).toEqual(['count', 'where']);
    expect(tokens.filter((token) => token.type === 'operator').map((token) => token.op)).toEqual([
      '>=',
      '>=',
    ]);
    expect(tokens.find((token) => token.type === 'subject')).toEqual({
      type: 'subject',
      text: 'contracts',
      source: 'entity',
    });
    expect(tokens.filter((token) => token.type === 'value').map((token) => token.text)).toEqual([
      '2',
      '5 000 000 USD',
    ]);
  });
});
