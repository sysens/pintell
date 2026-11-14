import { EMPTY_POSITION_PROFILE, type ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { draft, requirement, solo } from './__fixtures__/bids.js';
import { evaluateRequirement } from './requirement.js';
import {
  expressionDepth,
  MAX_EXPRESSION_DEPTH,
  validateExpertPosition,
  validateExpression,
  validateRequirementDraft,
} from './validate.js';

/** Requirements live in JSONB and are written by an extraction pipeline: a trust boundary. */
const SIMILAR: ExpressionNode = {
  kind: 'count',
  entity: 'contracts',
  op: '>=',
  value: 2,
  where: [
    { field: 'value', op: '>=', value: 5000000 },
    { field: 'completed', op: '==', value: true },
  ],
};

function codes(result: ReturnType<typeof validateRequirementDraft>): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.code);
}

describe('validateRequirementDraft', () => {
  it('round-trips a tree unchanged', () => {
    const result = validateRequirementDraft(
      draft({ key: 'similar_contracts_count', appliesTo: 'jv_combined', expression: SIMILAR }),
    );
    expect(result.ok && result.value.expression).toEqual(SIMILAR);
    expect(result.ok && result.value.appliesTo).toBe('jv_combined');
  });

  it('returns a value that evaluates', () => {
    const result = validateRequirementDraft(
      draft({ key: 'similar_contracts_count', expression: SIMILAR }),
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      const bid = solo(
        {},
        {
          contracts: [
            { value: 6_000_000, completed: true },
            { value: 8_000_000, completed: true },
          ],
        },
      );
      expect(evaluateRequirement(requirement(result.value.expression), bid).verdict).toBe(
        'satisfied',
      );
    }
  });

  it('upper-cases currency codes on the way in', () => {
    const result = validateRequirementDraft(
      draft({
        expression: {
          kind: 'scalar',
          key: 'annual_turnover_avg',
          op: '>=',
          value: { amount: 5, currency: 'usd' },
        },
      }),
    );
    expect(result.ok && result.value.expression).toEqual({
      kind: 'scalar',
      key: 'annual_turnover_avg',
      op: '>=',
      value: { amount: 5, currency: 'USD' },
    });
  });

  it('refuses an unknown comparator', () => {
    // @ts-expect-error -- a model wrote "≥"; the boundary must refuse it at runtime
    const expression: ExpressionNode = { kind: 'scalar', key: 'x', op: '≥', value: 1 };
    expect(validateRequirementDraft(draft({ expression })).ok).toBe(false);
  });

  it('refuses an unknown node kind', () => {
    // @ts-expect-error -- node kinds outside the grammar arrive from untyped model output
    const expression: ExpressionNode = { kind: 'regex', pattern: '.*' };
    expect(validateRequirementDraft(draft({ expression })).ok).toBe(false);
  });

  it('refuses an empty conjunction rather than passing a bidder vacuously', () => {
    expect(validateRequirementDraft(draft({ expression: { kind: 'all', children: [] } })).ok).toBe(
      false,
    );
  });

  it('refuses an unknown applies-to and a missing expression', () => {
    // @ts-expect-error -- an invented qualification-matrix column
    expect(validateRequirementDraft(draft({ appliesTo: 'jv_mostly' })).ok).toBe(false);
    expect(validateRequirementDraft(draft({ expression: undefined })).ok).toBe(false);
  });

  it('refuses a malformed key, and a too-long one rather than truncating it', () => {
    // The vocabulary itself is the `requirement_keys` table (operators add keys, and the
    // foreign key refuses an unknown one); here only the shape is checked.
    expect(codes(validateRequirementDraft(draft({ key: 'Annual Turnover' })))).not.toEqual([]);
    expect(validateRequirementDraft(draft({ key: `other:${'x'.repeat(200)}` })).ok).toBe(false);
    expect(validateRequirementDraft(draft({ key: 'other:site_visit_certificate' })).ok).toBe(true);
    expect(validateRequirementDraft(draft({ key: 'site_visit_certificate' })).ok).toBe(true);
  });

  it('refuses a quote that is empty and a confidence out of range', () => {
    expect(validateRequirementDraft(draft({ evidenceQuote: '' })).ok).toBe(false);
    expect(validateRequirementDraft(draft({ confidence: 1.5 })).ok).toBe(false);
  });

  it('refuses a tree deeper than the engine accepts', () => {
    let node: ExpressionNode = { kind: 'scalar', key: 'a', op: '>=', value: 1 };
    for (let level = 0; level < MAX_EXPRESSION_DEPTH; level += 1) {
      node = { kind: 'not', child: node };
    }
    expect(expressionDepth(node)).toBe(MAX_EXPRESSION_DEPTH + 1);
    expect(codes(validateRequirementDraft(draft({ expression: node })))).toEqual(['too_deep']);
  });
});

describe('validateExpression', () => {
  it('round-trips nested trees', () => {
    const tree: ExpressionNode = {
      kind: 'any',
      children: [
        { kind: 'count', entity: 'contracts', op: '>=', value: 2 },
        {
          kind: 'all',
          children: [
            { kind: 'scalar', key: 'years_in_business', op: '>=', value: 10 },
            { kind: 'not', child: { kind: 'scalar', key: 'debarred', op: '==', value: true } },
          ],
        },
      ],
    };
    const result = validateExpression(tree);
    expect(result.ok && result.value).toEqual(tree);
  });

  it('reports where a tree is broken', () => {
    const result = validateExpression({ kind: 'count', entity: 'contracts', op: '>=', value: -1 });
    expect(result.ok ? [] : result.issues.map((issue) => issue.path)).toEqual(['value']);
  });
});

describe('validateExpertPosition', () => {
  it('accepts a position with a quote and refuses one without', () => {
    const position = {
      title: 'Team Leader',
      roleSlug: null,
      count: 1,
      isMandatory: true,
      minimumQualifications: null,
      personMonths: null,
      assessment: null,
      ...EMPTY_POSITION_PROFILE,
      evidenceQuote: 'A Team Leader.',
    };
    expect(validateExpertPosition(position).ok).toBe(true);
    expect(validateExpertPosition({ ...position, evidenceQuote: '' }).ok).toBe(false);
  });

  it('takes what an RFP states about the position, and refuses a figure no document states', () => {
    const position = {
      title: 'K-1 Team Leader',
      roleSlug: null,
      count: 1,
      isMandatory: true,
      minimumQualifications: null,
      personMonths: 22.5,
      assessment: 'scored' as const,
      ...EMPTY_POSITION_PROFILE,
      code: 'K-1',
      isKeyExpert: true,
      isTeamLeader: true,
      maxPoints: 30,
      generalExperienceYears: 15,
      specificExperienceYears: 10,
      similarAssignments: 2,
      similarAssignmentYears: 2,
      evidenceQuote: 'K-1 Team Leader',
    };
    expect(validateExpertPosition(position).ok).toBe(true);
    // Silence is a null, never a zero.
    expect(validateExpertPosition({ ...position, maxPoints: 0 }).ok).toBe(false);
    expect(validateExpertPosition({ ...position, generalExperienceYears: 0 }).ok).toBe(false);
    expect(validateExpertPosition({ ...position, generalExperienceYears: 12.5 }).ok).toBe(false);
  });
});
