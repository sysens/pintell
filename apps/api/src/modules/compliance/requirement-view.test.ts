import { DEFAULT_COMPLIANCE_RULES } from '@pintell/domain/compliance';
import { describe, expect, it } from 'vitest';

import { describeIn, subjectKeys, toRequirementRow } from './requirement-view.js';
import { requirement } from './testing/compliance-fakes.js';
import { visibleRequirements } from './visible-requirements.js';

describe('describeIn', () => {
  it('renders the expression in the reader language with the same tokens', () => {
    const expression = { kind: 'exists', entity: 'contracts', label: 'Similar contract' } as const;
    expect(describeIn(expression, 'en')).toBe('at least one Similar contract');
    expect(describeIn(expression, 'uz')).toBe('kamida bitta Similar contract');
    expect(describeIn(expression, 'ru')).toBe('хотя бы один Similar contract');
  });

  it('names a key by the vocabulary in the reader language, as written when it holds none', () => {
    const expression = { kind: 'scalar', key: 'not_debarred', op: '==', value: true } as const;
    const labels = new Map([
      ['not_debarred', { en: 'Not debarred', uz: 'Ishtirokdan chetlatilmaganlik', ru: '' }],
    ]);
    expect(describeIn(expression, 'en', labels)).toBe('Not debarred = yes');
    expect(describeIn(expression, 'uz', labels)).toBe('Ishtirokdan chetlatilmaganlik = ha');
    expect(describeIn(expression, 'ru', labels)).toBe('not_debarred = да');
    expect(describeIn(expression, 'uz')).toBe('not_debarred = ha');
    expect(subjectKeys(expression)).toEqual(['not_debarred']);
  });
});

describe('toRequirementRow', () => {
  it('passes on what a second reading said of a quote read from a scan', () => {
    const { rows } = visibleRequirements(
      [
        requirement({ id: 'scan', scanCheck: 'differs' }),
        requirement({ id: 'file', key: 'bid_security' }),
      ],
      DEFAULT_COMPLIANCE_RULES,
    );
    const shown = rows.map((row) => toRequirementRow(row, 'org_1', 'en'));
    expect(shown.find((row) => row.id === 'scan')?.scanCheck).toBe('differs');
    // A quote from a file with its own text carries no verdict.
    expect(shown.find((row) => row.id === 'file')?.scanCheck).toBeNull();
  });
});
