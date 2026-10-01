import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { isAwaitingReview, selectRequirements, type CandidateRequirement } from './selection.js';

const at = (minute: number): Date => new Date(Date.UTC(2026, 8, 1, 9, minute));
const TREE: ExpressionNode = { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: 1 };

function row(fields: Partial<CandidateRequirement> & { id: string }): CandidateRequirement & {
  id: string;
} {
  return {
    key: 'annual_turnover_avg',
    layer: 'L3',
    runCreatedAt: at(0),
    grounding: 'verified',
    importance: 'medium',
    isMandatory: true,
    expression: TREE,
    reviewStatus: 'not_required',
    evidenceQuote: 'Minimum average annual turnover',
    sourceKind: 'tor',
    ...fields,
  };
}

describe('selectRequirements', () => {
  it('withholds and counts every row nobody can stand behind', () => {
    const selection = selectRequirements(
      [
        row({ id: 'shown' }),
        row({ id: 'rejected', key: 'liquid_assets', reviewStatus: 'rejected' }),
        row({ id: 'ghost', key: 'bid_security', grounding: 'not_found' }),
        row({ id: 'drift', key: 'equipment', grounding: 'value_mismatch' }),
        row({ id: 'blank', key: 'key_experts', evidenceQuote: '  ' }),
        // A stored tree that no longer parses: the schema wants at least one child.
        row({ id: 'broken', key: 'other:x', expression: { kind: 'all', children: [] } }),
      ],
      { rfpInTor: true },
    );
    expect(selection.rows.map((entry) => entry.id)).toEqual(['shown']);
    expect(selection.excluded).toEqual({
      notFound: 3,
      superseded: 0,
      rejected: 1,
      valueMismatch: 1,
    });
  });

  it('reads an RFP section only while the operator switch counts it as ToR', () => {
    const rows = [
      row({ id: 'rfp', sourceKind: 'rfp_section' }),
      row({ id: 'notice', layer: 'L1', sourceKind: null, key: 'bid_security' }),
    ];
    const on = selectRequirements(rows, { rfpInTor: true });
    const off = selectRequirements(rows, { rfpInTor: false });
    expect(on.rows.map((entry) => entry.id).sort()).toEqual(['notice', 'rfp']);
    expect(off.rows.map((entry) => entry.id)).toEqual(['notice']);
  });

  it('keeps a row awaiting review, for the assessment to hold out of its verdict', () => {
    const selection = selectRequirements([row({ id: 'low', reviewStatus: 'pending' })], {
      rfpInTor: true,
    });
    expect(selection.rows.map((entry) => [entry.id, isAwaitingReview(entry)])).toEqual([
      ['low', true],
    ]);
  });
});
