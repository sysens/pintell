import { chunks } from '@pintell/db';
import { describe, expect, it } from 'vitest';

import { render, testVector } from '../__fixtures__/sql.js';
import {
  cosineDistance,
  DEFAULT_EF_SEARCH,
  efSearchFor,
  MAX_EF_SEARCH,
  parseExtensionVersion,
  supportsIterativeScan,
  vectorLiteral,
  vectorSessionStatement,
} from './pgvector.js';

describe('pgvector version guard', () => {
  it('parses extension versions with or without a patch number', () => {
    expect(parseExtensionVersion('0.8.1')).toEqual([0, 8, 1]);
    expect(parseExtensionVersion('0.7')).toEqual([0, 7, 0]);
    expect(parseExtensionVersion('dev')).toBeNull();
  });

  it('enables iterative scans from 0.8.0 on, and never for an unknown version', () => {
    expect(supportsIterativeScan('0.8.0')).toBe(true);
    expect(supportsIterativeScan('0.8.6')).toBe(true);
    expect(supportsIterativeScan('0.10.0')).toBe(true);
    expect(supportsIterativeScan('1.0.0')).toBe(true);
    expect(supportsIterativeScan('0.7.4')).toBe(false);
    expect(supportsIterativeScan(null)).toBe(false);
    expect(supportsIterativeScan('garbage')).toBe(false);
  });
});

describe('efSearchFor', () => {
  it('never goes below the floor, so a small request still walks a useful graph', () => {
    expect(efSearchFor(20)).toBe(DEFAULT_EF_SEARCH);
  });

  it('grows with the request, because an HNSW scan returns at most ef_search rows', () => {
    expect(efSearchFor(240)).toBe(240);
  });

  it('stops at pgvector’s ceiling', () => {
    expect(efSearchFor(5_000)).toBe(MAX_EF_SEARCH);
  });
});

describe('vectorLiteral', () => {
  it('prints the pgvector text form', () => {
    expect(vectorLiteral(testVector()).startsWith('[0.1,0.2,')).toBe(true);
  });

  it('refuses a vector of another width instead of failing inside PostgreSQL', () => {
    expect(() => vectorLiteral([0.1, 0.2])).toThrow(RangeError);
  });

  it('refuses NaN and infinities', () => {
    const vector = testVector();
    vector[3] = Number.NaN;
    expect(() => vectorLiteral(vector)).toThrow(RangeError);
  });
});

describe('cosineDistance', () => {
  it('uses the operator the vector_cosine_ops HNSW index serves, on a vector-typed parameter', () => {
    const query = render(cosineDistance(chunks.embedding, testVector()));
    expect(query.sql).toBe('"chunks"."embedding" <=> $1::vector');
    expect(query.params).toHaveLength(1);
  });
});

describe('vectorSessionStatement', () => {
  it('sets ef_search transaction-locally', () => {
    const query = render(vectorSessionStatement({ efSearch: 150, iterativeScan: false }));
    expect(query.sql).toBe("select set_config('hnsw.ef_search', $1, true)");
    expect(query.params).toEqual(['150']);
  });

  it('adds relaxed-order iterative scanning in the same statement when asked', () => {
    const query = render(vectorSessionStatement({ efSearch: 40, iterativeScan: true }));
    expect(query.sql).toContain("set_config('hnsw.ef_search', $1, true)");
    expect(query.sql).toContain("set_config('hnsw.iterative_scan', 'relaxed_order', true)");
  });
});
