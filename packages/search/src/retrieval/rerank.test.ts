import { describe, expect, it } from 'vitest';

import {
  RERANK_DOCUMENT_MAX_CHARS,
  rerankCandidates,
  rerankDocument,
  type Reranker,
} from './rerank.js';

const candidates = ['alpha', 'beta', 'gamma', 'delta'].map((title) => ({
  title,
  content: `Passage about ${title}.`,
}));

function scripted(scores: readonly number[] | Error): Reranker & { seen: string[][] } {
  const seen: string[][] = [];
  return {
    name: 'scripted',
    seen,
    score(_query, documents) {
      seen.push([...documents]);
      return scores instanceof Error ? Promise.reject(scores) : Promise.resolve(scores);
    },
  };
}

describe('rerankCandidates', () => {
  it('changes nothing when no reranker is configured — the default', async () => {
    const outcome = await rerankCandidates(null, 'turnover', candidates);
    expect(outcome).toEqual({ items: candidates, scores: null, dropped: 0, error: null });
  });

  it('reorders by the reranker’s scores and cuts to topN only when it ran', async () => {
    const reranker = scripted([0.1, 0.9, 0.4, 0.7]);
    const outcome = await rerankCandidates(reranker, 'turnover', candidates, { topN: 3 });
    expect(outcome.items.map((item) => item.title)).toEqual(['beta', 'delta', 'gamma']);
    expect(outcome.scores).toEqual([0.9, 0.7, 0.4]);
    expect(outcome.dropped).toBe(1);
    expect(reranker.seen[0]?.[0]).toBe('alpha. Passage about alpha.');
  });

  it('keeps retrieval order when the backend fails, and hands back the error', async () => {
    const outcome = await rerankCandidates(scripted(new Error('503')), 'turnover', candidates);
    expect(outcome.items).toEqual(candidates);
    expect(outcome.error?.message).toBe('503');
  });

  it('refuses to zip a score list of the wrong length', async () => {
    const outcome = await rerankCandidates(scripted([0.5, 0.2]), 'turnover', candidates);
    expect(outcome.items).toEqual(candidates);
    expect(outcome.scores).toBeNull();
    expect(outcome.error?.message).toContain('2 usable scores for 4 passages');
  });

  it('refuses non-finite scores', async () => {
    const outcome = await rerankCandidates(scripted([1, Number.NaN, 0, 0]), 'q', candidates);
    expect(outcome.error).not.toBeNull();
  });

  it('does not call a backend for fewer than two candidates or an empty query', async () => {
    const reranker = scripted([1]);
    await rerankCandidates(reranker, 'q', candidates.slice(0, 1));
    await rerankCandidates(reranker, '  ', candidates);
    expect(reranker.seen).toEqual([]);
  });

  it('rejects a topN that is not a positive integer', async () => {
    await expect(
      rerankCandidates(scripted([1, 2, 3, 4]), 'q', candidates, { topN: 0 }),
    ).rejects.toThrow(RangeError);
  });
});

describe('rerankDocument', () => {
  it('prefixes the title for scoring and bounds the length', () => {
    expect(rerankDocument({ title: '', content: ' Only text ' })).toBe('Only text');
    expect(rerankDocument({ title: 'T', content: 'x'.repeat(5_000) })).toHaveLength(
      RERANK_DOCUMENT_MAX_CHARS,
    );
  });
});
