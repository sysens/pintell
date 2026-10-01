import type { RetrievalDegradedReason } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { type ArmOutcome, decideMode, embeddingDegradedReason } from './mode.js';

const hits = (count: number): ArmOutcome<object> => ({
  status: 'ok',
  hits: Array.from({ length: count }, (_, index) => ({ index })),
});
const down = (reason: RetrievalDegradedReason): ArmOutcome<object> => ({
  status: 'unavailable',
  reason,
  error: null,
});

describe('decideMode', () => {
  it('fuses both arms when both found something', () => {
    expect(decideMode(hits(3), hits(2))).toEqual({
      mode: 'hybrid',
      arms: ['dense', 'lexical'],
      degradedReason: null,
      applyDenseThreshold: false,
    });
  });

  it('labels the result by what produced it: dense alone, with the cosine floor', () => {
    expect(decideMode(hits(3), hits(0))).toEqual({
      mode: 'dense',
      arms: ['dense'],
      degradedReason: null,
      applyDenseThreshold: true,
    });
  });

  it('falls to lexical when the dense arm ran and found nothing, without calling it degraded', () => {
    expect(decideMode(hits(0), hits(4))).toMatchObject({
      mode: 'lexical',
      arms: ['lexical'],
      degradedReason: null,
    });
  });

  it('calls two healthy arms that found nothing hybrid, with nothing to fuse', () => {
    expect(decideMode(hits(0), hits(0))).toMatchObject({
      mode: 'hybrid',
      arms: [],
      degradedReason: null,
    });
  });

  it('degrades to lexical-only and says why when there is no embedding', () => {
    expect(decideMode(down('embeddings_unavailable'), hits(5))).toEqual({
      mode: 'lexical',
      arms: ['lexical'],
      degradedReason: 'embeddings_unavailable',
      applyDenseThreshold: false,
    });
  });

  it('degrades to dense-only, floor applied, when full text failed', () => {
    expect(decideMode(hits(5), down('lexical_search_failed'))).toEqual({
      mode: 'dense',
      arms: ['dense'],
      degradedReason: 'lexical_search_failed',
      applyDenseThreshold: true,
    });
  });

  it('returns nothing, with the first reason, when neither arm can run', () => {
    expect(decideMode(down('vector_search_failed'), down('lexical_search_failed'))).toEqual({
      mode: 'lexical',
      arms: [],
      degradedReason: 'vector_search_failed',
      applyDenseThreshold: false,
    });
  });

  it('keeps the degradation visible even when the surviving arm found nothing', () => {
    expect(decideMode(hits(0), down('lexical_search_failed'))).toMatchObject({
      mode: 'dense',
      arms: [],
      degradedReason: 'lexical_search_failed',
    });
  });
});

describe('embeddingDegradedReason', () => {
  it('separates a missing key from a failed request', () => {
    expect(embeddingDegradedReason('not_configured')).toBe('embeddings_unavailable');
    expect(embeddingDegradedReason('failed')).toBe('embeddings_failed');
    expect(embeddingDegradedReason('shape_mismatch')).toBe('embeddings_failed');
    expect(embeddingDegradedReason('aborted')).toBe('embeddings_failed');
  });
});
