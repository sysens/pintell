import { describe, expect, it } from 'vitest';

import { dedupeBy, type RankedRun, reciprocalRankFusion, RRF_K } from './fusion.js';

interface Item {
  id: string;
  from: string;
}

const item = (id: string, from = 'dense'): Item => ({ id, from });
const key = (entry: Item): string => entry.id;
const ids = (list: readonly { item: Item }[]): string[] => list.map((entry) => entry.item.id);

describe('reciprocalRankFusion', () => {
  it('reads ranks, never scores: agreement beats one arm’s first place', () => {
    const runs: RankedRun<Item>[] = [
      { arm: 'dense', items: [item('solo'), item('both')] },
      {
        arm: 'lexical',
        items: [item('x', 'lexical'), item('y', 'lexical'), item('both', 'lexical')],
      },
    ];
    const fused = reciprocalRankFusion(runs, { key });
    expect(ids(fused)[0]).toBe('both');
    expect(fused[0]?.score).toBeCloseTo(1 / (RRF_K + 2) + 1 / (RRF_K + 3), 12);
    expect(fused[0]?.ranks).toEqual({ dense: 2, lexical: 3 });
  });

  it('lets the first run that produced an item own it', () => {
    const fused = reciprocalRankFusion(
      [
        { arm: 'dense', items: [item('a', 'dense')] },
        { arm: 'lexical', items: [item('a', 'lexical')] },
      ],
      { key },
    );
    expect(fused[0]?.item.from).toBe('dense');
  });

  it('with one arm only, keeps that arm’s order and scores it by rank alone', () => {
    const fused = reciprocalRankFusion(
      [{ arm: 'lexical', items: [item('a'), item('b'), item('c')] }],
      { key },
    );
    expect(ids(fused)).toEqual(['a', 'b', 'c']);
    expect(fused.map((entry) => entry.score)).toEqual([1 / 61, 1 / 62, 1 / 63]);
    expect(fused[1]?.ranks).toEqual({ lexical: 2 });
  });

  it('breaks exact ties in the order the runs were given, dense first', () => {
    const dense = { arm: 'dense' as const, items: [item('d')] };
    const lexical = { arm: 'lexical' as const, items: [item('l')] };
    expect(ids(reciprocalRankFusion([dense, lexical], { key }))).toEqual(['d', 'l']);
    expect(ids(reciprocalRankFusion([lexical, dense], { key }))).toEqual(['l', 'd']);
  });

  it('imputes nothing for an arm that did not return an item', () => {
    const fused = reciprocalRankFusion(
      [
        { arm: 'dense', items: [item('a')] },
        { arm: 'lexical', items: [] },
      ],
      { key },
    );
    expect(fused[0]?.score).toBe(1 / (RRF_K + 1));
    expect(fused[0]?.ranks.lexical).toBeUndefined();
  });

  it('caps the fused list at the limit', () => {
    const many = Array.from({ length: 30 }, (_, index) => item(`c${String(index)}`));
    const fused = reciprocalRankFusion([{ arm: 'dense', items: many }], { key, limit: 20 });
    expect(fused).toHaveLength(20);
    expect(ids(fused).at(-1)).toBe('c19');
  });

  it('refuses a run that holds one item twice: it would be counted twice', () => {
    expect(() =>
      reciprocalRankFusion([{ arm: 'dense', items: [item('a'), item('a')] }], { key }),
    ).toThrow(RangeError);
  });

  it('honours a different k, and rejects a negative one', () => {
    const fused = reciprocalRankFusion([{ arm: 'dense', items: [item('a')] }], { key, k: 0 });
    expect(fused[0]?.score).toBe(1);
    expect(() => reciprocalRankFusion([], { key, k: -1 })).toThrow(RangeError);
  });

  it('returns nothing for no runs', () => {
    expect(reciprocalRankFusion([], { key })).toEqual([]);
  });
});

describe('dedupeBy', () => {
  it('keeps the first occurrence and the order', () => {
    const unique = dedupeBy([item('a', 'ref'), item('b'), item('a', 'fts')], key);
    expect(unique).toEqual([item('a', 'ref'), item('b')]);
  });
});
