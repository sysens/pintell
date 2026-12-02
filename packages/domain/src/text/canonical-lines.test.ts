import { describe, expect, it } from 'vitest';

import { verifyQuote } from '../compliance/grounding.js';
import { canonical, canonicalLines } from './canonical.js';

/** Section VI of EBRD-36513076 (2026-12-02), as the document text stores it. */
const STAFFING_TABLE = [
  'The minimum requirements for each position are as follows.',
  'Position | Education | Total experience, years | Experience on comparable projects',
  'Contract Manager | higher engineering | 10 | 5 years as contract or project manager',
  'Site Manager | higher civil engineering | 7 | 5 years as site manager',
  '',
  'Surveyor | higher or specialised secondary, geodesy | 5 | 3 years of setting out',
].join('\r\n');

describe('canonicalLines', () => {
  it('keeps the rows of a table on their own lines', () => {
    expect(canonicalLines(STAFFING_TABLE).split('\n')).toEqual([
      'The minimum requirements for each position are as follows.',
      'Position | Education | Total experience, years | Experience on comparable projects',
      'Contract Manager | higher engineering | 10 | 5 years as contract or project manager',
      'Site Manager | higher civil engineering | 7 | 5 years as site manager',
      'Surveyor | higher or specialised secondary, geodesy | 5 | 3 years of setting out',
    ]);
  });

  it('makes each line canonical: spaces, entities, look-alikes, invisible marks, footnotes', () => {
    expect(
      canonicalLines(
        '  the Bidders&rsquo;\u00A0\u00A0documents[1] \t\nre\u200Bquired \u2014 in full  ',
      ),
    ).toBe("the Bidders' documents\nrequired - in full");
  });

  it('joins a word a line break hyphenated, as canonical does', () => {
    expect(canonicalLines('the con-\ntractor shall')).toBe('the contractor shall');
  });

  it('leaves a break canonical does not read as a hyphenation a space', () => {
    // A page break, and a blank line: canonical keeps "atrof- muhitga" apart.
    expect(canonicalLines('atrof-\fmuhitga')).toBe('atrof- muhitga');
    expect(canonicalLines('atrof-\n\nmuhitga')).toBe('atrof- muhitga');
    expect(canonicalLines('Joint-\nVenture')).toBe('Joint-\nVenture');
  });

  it('is empty for no text', () => {
    expect(canonicalLines(null)).toBe('');
    expect(canonicalLines(undefined)).toBe('');
    expect(canonicalLines(' \n\t\n ')).toBe('');
  });

  it('canonicalises to exactly what canonical gives, so quotes are checked as before', () => {
    for (const raw of [
      STAFFING_TABLE,
      'Frequency: 48 \u2026 60 Hz\nnext line',
      'end of page.\n.\nNext page',
      'atrof-\fmuhitga',
      'atrof-\n\nmuhitga',
      'x-\u200B\ny',
      'line one\rstill one\nline two',
      '<p>First clause</p>\n<p>Second clause</p>',
      '1.1 Legal status |   Must meet requirement\n\n\n2.1 Historical Financial Performance',
    ]) {
      expect(canonical(canonicalLines(raw))).toBe(canonical(raw));
    }
  });

  it('lets a quote of one row, or of two rows as copied, be verified against the source', () => {
    const source = canonicalLines(STAFFING_TABLE);
    expect(
      verifyQuote('Site Manager | higher civil engineering | 7 | 5 years as site manager', source),
    ).toBe('verified');
    expect(
      verifyQuote(
        'Contract Manager | higher engineering | 10 | 5 years as contract or project manager\nSite Manager | higher civil engineering',
        source,
      ),
    ).toBe('verified');
    expect(verifyQuote('Site Manager | higher civil engineering | 9', source)).toBe('not_found');
  });
});
