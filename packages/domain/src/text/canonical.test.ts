import { describe, expect, it } from 'vitest';

import { canonical, canonicalPlain } from './canonical.js';
import { decodeEntities } from './entities.js';
import { splitSentences } from './sentences.js';

describe('canonical — legacy cases', () => {
  it('resolves character entities, since a quote carrying &rsquo; is never found in a PDF', () => {
    expect(canonical('the Bidders&rsquo; documents')).toBe("the Bidders' documents");
  });

  it('removes markup', () => {
    expect(canonical('<p>Bid Security of <strong>USD 1</strong></p>')).toBe(
      'Bid Security of USD 1.',
    );
  });

  it('ends a sentence at a paragraph break, because notice paragraphs omit the full stop', () => {
    expect(splitSentences(canonical('<p>First clause</p><p>Second clause</p>'))).toHaveLength(2);
  });

  it('drops footnote markers that land inside the phrases rules match on', () => {
    expect(canonical('joint venture member[1],')).toContain('joint venture member,');
  });

  it('returns an empty string for nothing', () => {
    expect(canonical(null)).toBe('');
    expect(canonical(undefined)).toBe('');
    expect(canonical('')).toBe('');
    expect(canonical('<p> </p>')).toBe('');
  });
});

describe('canonical — boundaries', () => {
  it('collapses the full stop a closing tag adds after existing punctuation', () => {
    expect(canonical('<p>3) Financial Capacity.</p><p>Minimum turnover</p>')).toBe(
      '3) Financial Capacity. Minimum turnover.',
    );
  });

  it('joins a stop detached by trailing space, so a cross-paragraph quote matches', () => {
    expect(canonical('<p>Digital Inclusion Project </p><p>Credit No: 7425-UZ.</p>')).toBe(
      'Digital Inclusion Project. Credit No: 7425-UZ.',
    );
  });

  it('treats any spelling of a line break as a sentence break', () => {
    expect(canonical('First<br>Second<br/>Third<br class="x">Fourth')).toBe(
      'First. Second. Third. Fourth',
    );
  });

  it('keeps words in adjacent table cells apart without ending the sentence', () => {
    const row = '<table><tr><td>Average annual turnover</td><td>USD 5,000,000</td></tr></table>';
    expect(canonical(row)).toBe('Average annual turnover USD 5,000,000.');
  });

  it('keeps a word split by an inline tag whole', () => {
    expect(canonical('Bid Secu<span class="hl">rity</span>')).toBe('Bid Security');
  });
});

describe('canonical — characters', () => {
  it('folds typographic quotes, dashes and spaces onto ASCII', () => {
    expect(canonical('\u{201C}Bidder\u{2019}s\u{201D} \u{2013} 5\u{00A0}000')).toBe(
      '"Bidder\'s" - 5 000',
    );
  });

  it('folds Russian guillemets and Uzbek modifier-letter apostrophes', () => {
    expect(canonical('\u{00AB}Oʻzbekiston\u{00BB} va Oʼzbek')).toBe('"O\'zbekiston" va O\'zbek');
  });

  it('folds an acute accent used as an apostrophe before NFKC can decompose it', () => {
    expect(canonical('o\u{00B4}zbek')).toBe("o'zbek");
  });

  it('applies NFKC, so ligatures and full-width forms read as plain letters', () => {
    expect(canonical('\u{FB01}nancial \u{FF35}\u{FF33}\u{FF24}')).toBe('financial USD');
  });

  it('removes invisible characters a PDF text layer leaves inside words', () => {
    expect(canonical('turn\u{00AD}over of US\u{200B}D')).toBe('turnover of USD');
  });

  it('decodes doubly escaped references', () => {
    expect(canonical('USD&amp;nbsp;5')).toBe('USD 5');
  });

  it('keeps encoded markup as literal text rather than markup', () => {
    expect(canonical('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe('<script>alert(1)</script>');
  });

  it('collapses whitespace runs, including line breaks', () => {
    expect(canonicalPlain('  a \n\t b   c ')).toBe('a b c');
  });
});

describe('decodeEntities', () => {
  it('decodes named, decimal and hexadecimal references', () => {
    expect(decodeEntities('&eacute; &#233; &#xE9; &#Xe9;')).toBe('é é é é');
  });

  it('reads C1 code points as Windows-1252, as browsers do', () => {
    expect(decodeEntities('&#146; &#150;')).toBe('\u{2019} \u{2013}');
  });

  it('resolves legacy names without a semicolon by their longest prefix', () => {
    expect(decodeEntities('&copy2024 &amp &notit;')).toBe('©2024 & ¬it;');
  });

  it('leaves unknown names and bare ampersands alone', () => {
    expect(decodeEntities('AT&T &bogus; R&D')).toBe('AT&T &bogus; R&D');
  });

  it('replaces impossible code points and drops control characters', () => {
    expect(decodeEntities('a&#0;b&#xD800;c&#1114112;d')).toBe('a\u{FFFD}b\u{FFFD}c\u{FFFD}d');
    expect(decodeEntities('a&#1;b')).toBe('ab');
  });
});

describe('canonical — words a PDF broke across lines', () => {
  it('joins a word hyphenated at a line break, so its quote is found', () => {
    expect(canonicalPlain('as a con-\ntractor or joint')).toBe('as a contractor or joint');
    expect(canonicalPlain('experi\u{00AD}\nence in')).toBe('experience in');
  });

  it('leaves a hyphen that is no line-break hyphenation alone', () => {
    expect(canonicalPlain('Joint-\nVenture partners')).toBe('Joint- Venture partners');
    expect(canonicalPlain('2016-\n2025')).toBe('2016- 2025');
    expect(canonicalPlain('well-known firms')).toBe('well-known firms');
  });
});
