import { describe, expect, it } from 'vitest';

import { denseHit, lexicalHit, NOW } from '../__fixtures__/hits.js';
import { type AssembleInput, assemble, SCORE_THRESHOLD } from './assemble.js';
import type { ArmHit } from './hit-row.js';
import type { ArmOutcome } from './mode.js';

const ok = (hits: ArmHit[]): ArmOutcome<ArmHit> => ({ status: 'ok', hits });
const failed: ArmOutcome<ArmHit> = {
  status: 'unavailable',
  reason: 'lexical_search_failed',
  error: new Error('boom'),
};

function run(overrides: Partial<AssembleInput>) {
  return assemble({
    dense: ok([]),
    lexical: ok([]),
    limit: 10,
    overfetch: 2,
    scopedToNotice: false,
    preferOpen: false,
    now: NOW,
    ...overrides,
  });
}

const COPIED =
  'Interested eligible bidders may obtain further information from the implementing agency office address below';

describe('assemble', () => {
  it('fuses both arms by rank and ignores the cosine floor while fusing', () => {
    const { hits, decision } = run({
      dense: ok([denseHit('weak', 0.31), denseHit('both', 0.9)]),
      lexical: ok([lexicalHit('both'), lexicalHit('text')]),
    });
    expect(decision.mode).toBe('hybrid');
    expect(hits.map((hit) => hit.row.id)).toEqual(['both', 'weak', 'text']);
    expect(hits[0]).toMatchObject({
      similarity: 0.9,
      ranks: { dense: 2, lexical: 1 },
      matchedBy: ['dense', 'lexical'],
    });
    expect(hits[2]).toMatchObject({ similarity: null, ranks: { dense: null, lexical: 2 } });
  });

  it('applies the cosine floor when the dense arm answers alone', () => {
    const { hits, decision } = run({
      dense: ok([denseHit('near', 0.72), denseHit('noise', SCORE_THRESHOLD - 0.01)]),
    });
    expect(decision.mode).toBe('dense');
    expect(hits.map((hit) => hit.row.id)).toEqual(['near']);
  });

  it('applies the floor when full text failed, and reports the degradation', () => {
    const { hits, decision } = run({
      dense: ok([denseHit('near', 0.8), denseHit('noise', 0.2)]),
      lexical: failed,
      scoreThreshold: 0.75,
    });
    expect(decision).toMatchObject({ mode: 'dense', degradedReason: 'lexical_search_failed' });
    expect(hits.map((hit) => hit.row.id)).toEqual(['near']);
  });

  it('names a passage the reference probe found', () => {
    const { hits } = run({
      dense: ok([denseHit('about', 0.8)]),
      lexical: ok([lexicalHit('named', {}, true), lexicalHit('about')]),
    });
    expect(hits.find((hit) => hit.row.id === 'named')?.matchedBy).toEqual(['reference']);
    expect(hits.find((hit) => hit.row.id === 'about')?.matchedBy).toEqual(['dense', 'lexical']);
  });

  it('states whether each passage’s tender takes bids now', () => {
    const { hits } = run({
      lexical: ok([
        lexicalHit('open'),
        lexicalHit('closed', { deadlineAt: new Date('2026-01-10T00:00:00Z') }),
        lexicalHit('award', { noticeType: 'Contract Award' }),
        lexicalHit('upload', { noticeId: null, noticeType: null, deadlineAt: null }),
        lexicalHit('undated', { deadlineAt: null }),
      ]),
    });
    expect(Object.fromEntries(hits.map((hit) => [hit.row.id, hit.tenderOpen]))).toEqual({
      open: true,
      closed: false,
      award: false,
      upload: null,
      undated: null,
    });
  });

  it('puts open tenders first when asked, keeping relevance order within each group', () => {
    const past = { deadlineAt: new Date('2025-05-01T00:00:00Z') };
    const { hits } = run({
      preferOpen: true,
      dense: ok([
        denseHit('old1', 0.9, past),
        denseHit('live1', 0.8),
        denseHit('old2', 0.7, past),
        denseHit('live2', 0.6),
      ]),
    });
    expect(hits.map((hit) => hit.row.id)).toEqual(['live1', 'live2', 'old1', 'old2']);
  });

  it('drops a copied template paragraph through the ai package’s selection', () => {
    const { hits } = run({
      lexical: ok([
        lexicalHit('first', { text: COPIED }),
        lexicalHit('copy', { text: `${COPIED}.` }),
        lexicalHit('other'),
      ]),
    });
    expect(hits.map((hit) => hit.row.id)).toEqual(['first', 'other']);
  });

  it('caps one notice’s passages unless the search is scoped to it', () => {
    const same = { noticeId: 'OP1' };
    const lexical = ok(['a', 'b', 'c', 'd'].map((id) => lexicalHit(id, same)));
    expect(run({ lexical }).hits).toHaveLength(3);
    expect(run({ lexical, scopedToNotice: true }).hits).toHaveLength(4);
  });

  it('offers selection only limit × overfetch candidates, so a thin result is shown thin', () => {
    const lexical = ok([
      lexicalHit('first', { text: COPIED }),
      lexicalHit('copy', { text: COPIED }),
      lexicalHit('third'),
    ]);
    expect(run({ lexical, limit: 2, overfetch: 1 }).hits.map((hit) => hit.row.id)).toEqual([
      'first',
    ]);
    expect(run({ lexical, limit: 2, overfetch: 2 }).hits.map((hit) => hit.row.id)).toEqual([
      'first',
      'third',
    ]);
  });

  it('rejects a limit or overfetch that is not a positive integer', () => {
    expect(() => run({ limit: 0 })).toThrow(RangeError);
    expect(() => run({ overfetch: 1.5 })).toThrow(RangeError);
  });
});
