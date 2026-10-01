import { describe, expect, it } from 'vitest';

import { clipAtWord, endAtWord } from './text.js';

describe('clipAtWord', () => {
  it('leaves text within the cap alone', () => {
    expect(clipAtWord('Inception Report', 100)).toBe('Inception Report');
  });

  it('ends longer text at a whole word, with an ellipsis, within the cap', () => {
    const clipped = clipAtWord(
      'Technical guidelines for preparing sustainable project reports',
      40,
    );
    expect(clipped).toBe('Technical guidelines for preparing…');
    expect(Array.from(clipped).length).toBeLessThanOrEqual(40);
  });

  it('cuts one word longer than the cap where it must', () => {
    expect(clipAtWord('x'.repeat(10), 5)).toBe('xxxx…');
  });
});

describe('endAtWord', () => {
  it('drops the word a source cut in half', () => {
    expect(endAtWord('considering climate resil')).toBe('considering climate…');
    expect(endAtWord('project design and monitoring; economica')).toBe(
      'project design and monitoring…',
    );
  });
});
