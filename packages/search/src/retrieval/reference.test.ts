import { describe, expect, it } from 'vitest';

import { containsPattern, MAX_REFERENCE_CODES, referenceCodes } from './reference.js';

describe('referenceCodes', () => {
  it('finds a borrower reference inside a question', () => {
    expect(referenceCodes('What does TRIP-CS-01 require?')).toEqual(['TRIP-CS-01']);
    expect(referenceCodes('UZ-MOF-42 deadline')).toEqual(['UZ-MOF-42']);
    expect(referenceCodes('bid SPN-2024 status')).toEqual(['SPN-2024']);
  });

  it('ignores hyphenated words without a digit', () => {
    expect(referenceCodes('pre-qualification and e-procurement rules')).toEqual([]);
  });

  it('ignores codes without a hyphen: a bare id is not reference-shaped', () => {
    expect(referenceCodes('project P176060 notice OP00460945')).toEqual([]);
  });

  it('keeps each code once, whatever its case, in the order typed', () => {
    expect(referenceCodes('TRIP-CS-01 vs trip-cs-01 vs UZ-MOF-42')).toEqual([
      'TRIP-CS-01',
      'UZ-MOF-42',
    ]);
  });

  it(`probes at most ${String(MAX_REFERENCE_CODES)} codes`, () => {
    expect(referenceCodes('A-1 B-2 C-3 D-4')).toEqual(['A-1', 'B-2', 'C-3']);
  });

  it('is stateless across calls despite the global pattern', () => {
    expect(referenceCodes('TRIP-CS-01')).toEqual(['TRIP-CS-01']);
    expect(referenceCodes('TRIP-CS-01')).toEqual(['TRIP-CS-01']);
  });
});

describe('containsPattern', () => {
  it('wraps a code for a substring ILIKE', () => {
    expect(containsPattern('TRIP-CS-01')).toBe('%TRIP-CS-01%');
  });

  it('escapes LIKE wildcards and the escape character', () => {
    expect(containsPattern('a%b_c\\')).toBe('%a\\%b\\_c\\\\%');
  });
});
