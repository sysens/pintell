import { describe, expect, it } from 'vitest';

import { testVector } from '../__fixtures__/sql.js';
import {
  type ChunkRowsInput,
  chunkRows,
  embeddingInputs,
  HEADING_SEPARATOR,
  type IndexableChunk,
  validateChunks,
} from './rows.js';

const DOCUMENT = '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2';

function chunk(ordinal: number, overrides: Partial<IndexableChunk> = {}): IndexableChunk {
  return {
    ordinal,
    text: `Passage ${String(ordinal)}.`,
    embedText: `Passage ${String(ordinal)}.`,
    charStart: ordinal * 20,
    charEnd: ordinal * 20 + 11,
    page: null,
    headingPath: null,
    ...overrides,
  };
}

function input(overrides: Partial<ChunkRowsInput> = {}): ChunkRowsInput {
  return {
    sourceKey: `document:${DOCUMENT}`,
    sourceType: 'document',
    scope: { kind: 'document', documentId: DOCUMENT, noticeId: 'OP1' },
    ownerOrganizationId: null,
    chunks: [chunk(0), chunk(1)],
    vectors: [testVector(1), testVector(2)],
    payload: { isAward: false, category: 'consulting', subcategory: 'audit' },
    chunkId: (sourceKey, ordinal) => `${sourceKey}#${String(ordinal)}`,
    ...overrides,
  };
}

describe('chunkRows', () => {
  it('derives each id from the source key and ordinal, never allocates one', () => {
    expect(chunkRows(input()).map((row) => row.id)).toEqual([
      `document:${DOCUMENT}#0`,
      `document:${DOCUMENT}#1`,
    ]);
  });

  it('files document chunks under their document and the notice they came with', () => {
    const [row] = chunkRows(input({ ownerOrganizationId: 'org_1' }));
    expect(row).toMatchObject({
      documentId: DOCUMENT,
      noticeId: 'OP1',
      ownerOrganizationId: 'org_1',
      category: 'consulting',
      subcategory: 'audit',
      isAward: false,
    });
  });

  it('files notice chunks under the notice with no document', () => {
    const [row] = chunkRows(
      input({
        sourceKey: 'notice:OP1',
        sourceType: 'notice',
        scope: { kind: 'notice', noticeId: 'OP1' },
      }),
    );
    expect(row).toMatchObject({ noticeId: 'OP1', documentId: null, sourceType: 'notice' });
  });

  it('stores an unlocated passage as the empty range, never a guessed one', () => {
    const rows = chunkRows(
      input({ chunks: [chunk(0, { charStart: null, charEnd: null }), chunk(1)] }),
    );
    expect(rows[0]).toMatchObject({ charStart: 0, charEnd: 0 });
  });

  it('joins the heading path with the breadcrumb separator and drops blank parts', () => {
    const rows = chunkRows(
      input({
        chunks: [
          chunk(0, { headingPath: ['Section 3', ' ', 'Qualification'] }),
          chunk(1, { headingPath: [] }),
        ],
      }),
    );
    expect(rows[0]?.headingPath).toBe(`Section 3${HEADING_SEPARATOR}Qualification`);
    expect(rows[1]?.headingPath).toBeNull();
  });

  it('stores a keyword-only source without vectors', () => {
    expect(chunkRows(input({ vectors: null })).map((row) => row.embedding)).toEqual([null, null]);
  });

  it('refuses vectors that do not line up with the chunks', () => {
    expect(() => chunkRows(input({ vectors: [testVector()] }))).toThrow(RangeError);
    expect(() => chunkRows(input({ vectors: [testVector(), [0.1, 0.2]] }))).toThrow(RangeError);
  });
});

describe('validateChunks', () => {
  const validating = (list: IndexableChunk[]) => () => {
    validateChunks(list);
  };

  it('requires ordinals 0..n-1 in order, so stale rows can be removed as ordinal ≥ n', () => {
    expect(validating([chunk(0), chunk(2)])).toThrow(RangeError);
    expect(validating([chunk(1), chunk(0)])).toThrow(RangeError);
    expect(validating([chunk(0), chunk(1)])).not.toThrow();
  });

  it('rejects half-located, out-of-order or fractional offsets', () => {
    expect(validating([chunk(0, { charEnd: null })])).toThrow(RangeError);
    expect(validating([chunk(0, { charStart: 30, charEnd: 10 })])).toThrow(RangeError);
    expect(validating([chunk(0, { charStart: 1.5 })])).toThrow(RangeError);
  });

  it('rejects blank text and impossible pages', () => {
    expect(validating([chunk(0, { text: '  ' })])).toThrow(RangeError);
    expect(validating([chunk(0, { page: 0 })])).toThrow(RangeError);
  });
});

describe('embeddingInputs', () => {
  it('embeds the breadcrumbed text, or the passage when a chunker left it blank', () => {
    expect(
      embeddingInputs([
        chunk(0, { embedText: 'Financial Capacity › average of the last three years' }),
        chunk(1, { embedText: ' ' }),
      ]),
    ).toEqual(['Financial Capacity › average of the last three years', 'Passage 1.']);
  });
});
