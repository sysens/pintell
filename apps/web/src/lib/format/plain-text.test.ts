import { describe, expect, it } from 'vitest';

import { reflowLines } from './plain-text';

describe('reflowLines', () => {
  it('joins a PDF page wrap that continues the sentence', () => {
    expect(reflowLines('covers one-tenth of the country’s total\nland area.')).toBe(
      'covers one-tenth of the country’s total land area.',
    );
    expect(reflowLines('по всей\nтерритории')).toBe('по всей территории');
  });

  it('keeps breaks before a capital, a bullet or a number, and after a full stop', () => {
    const text = 'Inception Report\nFinal Report\n•\tIdentify needs\n1. Scope\nDone.\nnext';
    expect(reflowLines(text)).toBe(text);
  });
});
