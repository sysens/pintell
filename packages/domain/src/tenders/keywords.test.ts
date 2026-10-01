import { describe, expect, it } from 'vitest';

import { compileKeywords, containsKeyword, keywordConfidence } from './keywords.js';

// Every case is from the deployed mirror; the counts are how many of the 11,771
// consulting notices the substring test got wrong on that keyword alone.

describe('false hits the substring test produced', () => {
  it('does not read information as the French for training (3,594 notices)', () => {
    expect(containsKeyword('formation', 'provision of information systems')).toBe(false);
    expect(containsKeyword('formation', 'formation professionnelle des cadres')).toBe(true);
  });

  it('does not read a registry as a GIS (3,137 notices)', () => {
    expect(containsKeyword('gis', 'support to the land registry and registration')).toBe(false);
    expect(containsKeyword('gis', 'gis mapping of the district')).toBe(true);
  });

  it('does not read an enterprise as an ERP (2,088 notices)', () => {
    expect(containsKeyword('erp', 'enterprise development and interpersonal skills')).toBe(false);
    expect(containsKeyword('erp', 'erp implementation for the treasury')).toBe(true);
  });

  it('does not read an auditorium as an audit', () => {
    // The one that reached a user: moot courtroom furniture shown as a
    // competitor contract to a firm reading an audit tender.
    expect(containsKeyword('audit', 'auditorium and moot courtroom furniture')).toBe(false);
  });

  it('does not read prevention as an event', () => {
    expect(containsKeyword('event', 'prevention of soil erosion')).toBe(false);
  });
});

describe('inflections that must still match', () => {
  it('matches plurals, agent nouns and longer derived forms', () => {
    expect(containsKeyword('audit', 'external audits of the project')).toBe(true);
    expect(containsKeyword('audit', 'the auditor shall report annually')).toBe(true);
    expect(containsKeyword('architect', 'architecture and urban design')).toBe(true);
    expect(containsKeyword('digital', 'digitalization of the registry')).toBe(true);
  });

  it('matches a multi-word phrase mid-sentence', () => {
    expect(containsKeyword('supply of', 'contract for the supply of medical equipment')).toBe(true);
  });

  it('normalises raw text and accents on both sides', () => {
    expect(
      containsKeyword('Renforcement des capacités', 'RENFORCEMENT DES CAPACITES des agents'),
    ).toBe(true);
  });
});

describe('compileKeywords', () => {
  it('normalises a hyphenated phrase the way the text is normalised', () => {
    // The legacy `non-consulting` entry kept its hyphen and never matched.
    const [keyword] = compileKeywords([['non-consulting', 6]]);
    expect(keyword?.phrase).toBe('non consulting');
    expect(keyword?.test(' provision of non consulting services ')).toBe(true);
  });

  it('does not count a keyword negated by a preceding "non"', () => {
    expect(containsKeyword('consulting serv', 'non-consulting services')).toBe(false);
    expect(containsKeyword('consulting serv', 'consulting services')).toBe(true);
    expect(containsKeyword('audit', 'a non audit engagement')).toBe(false);
  });

  it('refuses an entry that could never match', () => {
    expect(() => compileKeywords([['--', 1]])).toThrow();
  });
});

describe('keywordConfidence', () => {
  it('is the share damped by strength, bounded to 0..1', () => {
    expect(keywordConfidence(18, 18, 18)).toBe(1);
    expect(keywordConfidence(9, 18, 18)).toBe(0.25);
    expect(keywordConfidence(0, 0, 18)).toBe(0);
  });
});
