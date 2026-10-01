import { describe, expect, it } from 'vitest';

import { CHUNK_ID_NAMESPACE, chunkId, uuidV5 } from './chunk-id.js';
import { chunkSentences } from './sentence-chunker.js';
import { sentenceRanges, splitSentences } from './sentences.js';

const SMALL = { chunkChars: 120, minChunkChars: 10 };

describe('chunk ids', () => {
  // A chunk's id is derived from its source and position, never allocated.
  it('matches the RFC 4122 version-5 algorithm', () => {
    // Python: uuid.uuid5(uuid.NAMESPACE_DNS, "python.org")
    expect(uuidV5('6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'python.org')).toBe(
      '886313e1-3b8a-5372-9b90-0c9aee199e5d',
    );
  });

  it('gives the same position the same id, always', () => {
    expect(chunkId('notice:42', 3)).toBe(chunkId('notice:42', 3));
    expect(chunkId('notice:42', 3)).toBe(uuidV5(CHUNK_ID_NAMESPACE, 'notice:42|3'));
  });

  it('separates positions and sources', () => {
    expect(chunkId('notice:42', 3)).not.toBe(chunkId('notice:42', 4));
    expect(chunkId('notice:42', 3)).not.toBe(chunkId('notice:43', 3));
  });

  it('sets the version and variant bits', () => {
    expect(chunkId('document:abc', 0)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('refuses a malformed namespace or position', () => {
    expect(() => uuidV5('not-a-uuid', 'x')).toThrow(RangeError);
    expect(() => chunkId('notice:1', -1)).toThrow(RangeError);
    expect(() => chunkId('', 0)).toThrow(RangeError);
  });
});

describe('splitSentences', () => {
  it('splits on terminal punctuation followed by a capital', () => {
    expect(
      splitSentences('Bids are due. Late bids are rejected! Is a JV allowed? (Yes.) Then sign.'),
    ).toEqual([
      'Bids are due.',
      'Late bids are rejected!',
      'Is a JV allowed?',
      // A closing parenthesis hides the full stop from the boundary rule: under-split, by design.
      '(Yes.) Then sign.',
    ]);
  });

  it('does not end a sentence at a known abbreviation, across any whitespace', () => {
    const text = 'See Contract No.\n  Five for details. Acme Co. Ltd. Signed it.';
    expect(splitSentences(text)).toEqual([
      'See Contract No.\n  Five for details.',
      'Acme Co. Ltd. Signed it.',
    ]);
    for (const range of sentenceRanges(text)) {
      expect(text.slice(range.start, range.end)).toBe(text.slice(range.start, range.end).trim());
    }
  });

  it('splits Cyrillic text, which the legacy [A-Z] pattern never did', () => {
    expect(splitSentences('Срок подачи заявок истёк. Тендер закрыт.')).toEqual([
      'Срок подачи заявок истёк.',
      'Тендер закрыт.',
    ]);
  });

  it('treats a paragraph break as a boundary', () => {
    expect(splitSentences('Section 3\n\nQualification requirements')).toEqual([
      'Section 3',
      'Qualification requirements',
    ]);
  });
});

describe('chunkSentences', () => {
  it('produces chunks whose offsets select exactly their text', () => {
    // A chunk whose text and range disagree is a highlight over the wrong
    // words — the failure that looks fine in every screenshot.
    const text =
      'The bidder shall demonstrate an average annual turnover of USD 22.4 million. Experience of at least ' +
      'three similar contracts is required. Bids must remain valid for 120 days.';
    const chunks = chunkSentences(text, SMALL);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(text.slice(chunk.charStart ?? -1, chunk.charEnd ?? -1)).toBe(chunk.text);
      expect(chunk.embedText).toBe(chunk.text);
      expect(chunk).toMatchObject({ page: null, headingPath: null });
    }
  });

  it('never splits a sentence across chunks while packing', () => {
    const sentences = Array.from(
      { length: 30 },
      (_, n) => `Requirement number ${n} states a clear and separate condition.`,
    );
    const text = sentences.join(' ');
    for (const chunk of chunkSentences(text, SMALL)) {
      expect(chunk.text.length).toBeLessThanOrEqual(SMALL.chunkChars);
      expect(sentences.some((sentence) => chunk.text.startsWith(sentence))).toBe(true);
      expect(chunk.text.endsWith('condition.')).toBe(true);
    }
  });

  it('splits a single sentence longer than the cap into exact pieces', () => {
    const long = `The bidder ${'shall comply with the requirement '.repeat(12)}.`;
    const chunks = chunkSentences(long, SMALL);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.map((chunk) => chunk.text).join(' ')).toBe(long);
    for (const chunk of chunks) {
      expect(long.slice(chunk.charStart ?? -1, chunk.charEnd ?? -1)).toBe(chunk.text);
      expect(chunk.text.length).toBeLessThanOrEqual(SMALL.chunkChars + SMALL.minChunkChars);
    }
  });

  it('drops a source that is only headings and page numbers', () => {
    expect(chunkSentences('A. 12.', { minChunkChars: 80 })).toEqual([]);
  });

  it('keeps a short final sentence by joining it to the chunk before', () => {
    const text = `${'Word '.repeat(22).trim()}. Valid 90 days.`;
    const chunks = chunkSentences(text, { chunkChars: 110, minChunkChars: 20 });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text.endsWith('Valid 90 days.')).toBe(true);
  });

  it('produces nothing for an empty source rather than one empty chunk', () => {
    expect(chunkSentences('')).toEqual([]);
    expect(chunkSentences('   \n  ')).toEqual([]);
  });

  it('numbers chunks uniquely and in order', () => {
    const text = Array.from(
      { length: 40 },
      (_, n) => `Requirement number ${n} states a clear and separate condition.`,
    ).join(' ');
    const ordinals = chunkSentences(text, SMALL).map((chunk) => chunk.ordinal);
    expect(ordinals).toEqual(ordinals.map((_, index) => index));
  });

  it('uses the legacy sizes by default', () => {
    const text = Array.from(
      { length: 60 },
      (_, n) => `Clause ${n} of the conditions of contract applies in full.`,
    ).join(' ');
    const chunks = chunkSentences(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      // At most the target plus an absorbed remainder shorter than the minimum.
      expect(chunk.text.length).toBeLessThanOrEqual(900 + 80);
    }
    expect(() => chunkSentences(text, { chunkChars: 0 })).toThrow(RangeError);
  });
});
