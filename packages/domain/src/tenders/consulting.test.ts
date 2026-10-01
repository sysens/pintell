import { describe, expect, it } from 'vitest';

import { classifyAudience } from './consulting.js';

describe('classifyAudience', () => {
  it('identifies an individual selection by the method name', () => {
    const guess = classifyAudience({
      category: 'consulting',
      procurementMethodCode: 'INDV',
      procurementMethodName: 'Individual Consultant Selection',
    });
    expect(guess).toEqual({
      audience: 'individual',
      basis: 'method_name',
      evidence: 'Individual Consultant Selection',
    });
  });

  it('still reads an unknown code as individual when the name says so', () => {
    const guess = classifyAudience({
      category: 'consulting',
      procurementMethodCode: 'XYZ',
      procurementMethodName: 'Selection of Individual Consultants',
    });
    expect(guess.audience).toBe('individual');
  });

  it.each(['CQS', 'QCBS', 'QBS', 'LCS', 'FBS', 'qcbs '])(
    'labels %s as a firm selection',
    (code) => {
      const guess = classifyAudience({ category: 'consulting', procurementMethodCode: code });
      expect(guess.audience).toBe('firm');
      expect(guess.basis).toBe('method_code');
    },
  );

  it('leaves a method open to both audiences unanswered', () => {
    const guess = classifyAudience({
      category: 'consulting',
      procurementMethodCode: 'CDS',
      procurementMethodName: 'Direct Selection',
    });
    expect(guess.audience).toBeNull();
    expect(guess.basis).toBe('ambiguous_method');
  });

  it('answers nothing without a method signal', () => {
    expect(classifyAudience({ category: 'consulting' })).toEqual({
      audience: null,
      basis: 'no_signal',
      evidence: null,
    });
  });

  it.each(['supply', 'construction'] as const)('gives %s no audience', (category) => {
    const guess = classifyAudience({ category, procurementMethodCode: 'RFB' });
    expect(guess.audience).toBeNull();
    expect(guess.basis).toBe('not_consulting');
  });
});
