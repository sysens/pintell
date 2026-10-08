import { describe, expect, it } from 'vitest';

import { describeIn, subjectKeys } from './requirement-view.js';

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
