import { describe, expect, it } from 'vitest';

import { questionWords, routeQuestion, type RoutingInput } from './routing.js';

const TIERED = {
  deep: { model: 'claude-opus-5', effort: 'medium' as const },
  fast: { model: 'claude-sonnet-5', effort: 'low' as const },
};

function route(question: string, overrides: Partial<RoutingInput> = {}) {
  return routeQuestion({ question, noticeId: null, historyTurns: 0, ...TIERED, ...overrides });
}

describe('routing', () => {
  it('sends a scoped lookup to the cheap tier', () => {
    const chosen = route('Aloqa uchun pochta qanday?', { noticeId: 'OP-1' });
    expect(chosen).toMatchObject({
      tier: 'fast',
      model: 'claude-sonnet-5',
      effort: 'low',
      reason: 'lookup:word',
    });
  });

  it('lets an analysis word beat a lookup word', () => {
    const chosen = route('What is the deadline and how does it compare with the others?', {
      noticeId: 'OP-1',
    });
    expect(chosen).toMatchObject({ tier: 'deep', reason: 'analysis:word' });
  });

  it('does not treat an unscoped lookup as a field lookup', () => {
    expect(route('What is the deadline?')).toMatchObject({
      tier: 'deep',
      reason: 'analysis:unscoped',
    });
  });

  it('treats a long question as complex whatever it says', () => {
    expect(route(Array(30).fill('muddat').join(' '), { noticeId: 'OP-1' }).reason).toBe(
      'analysis:length',
    );
  });

  it('sends an unrecognised question to the capable tier', () => {
    expect(route("Bu tender bo'yicha nimalarni bilishim kerak?")).toMatchObject({
      tier: 'deep',
      reason: 'analysis:default',
    });
  });

  it('treats a scoped opener as a lookup', () => {
    expect(route('Bu nima?', { noticeId: 'OP-1' }).reason).toBe('lookup:scoped_opener');
    expect(route('Bu nima?', { noticeId: 'OP-1', historyTurns: 2 }).reason).toBe(
      'analysis:default',
    );
  });

  it('matches whole words, not substrings (legacy D39)', () => {
    expect(
      route('Is the brisk delivery schedule confirmed here?', { noticeId: 'OP-1' }).reason,
    ).not.toBe('analysis:word');
  });

  it('reads Russian and Uzbek, including phrases and apostrophe variants', () => {
    expect(route('Сравните требования по обороту').reason).toBe('analysis:word');
    expect(route('Ushbu tenderlarni taqqoslang').reason).toBe('analysis:word');
    expect(route('Nima uchun bu talab qilinadi?').reason).toBe('analysis:word');
    expect(route(`O${String.fromCharCode(0x02bb)}rtacha aylanma qancha?`).reason).toBe(
      'analysis:word',
    );
    expect(route('What is the e-mail?', { noticeId: 'OP-1' }).reason).toBe('lookup:word');
  });

  it('reports a lookup honestly when no fast tier is configured', () => {
    const chosen = route('Contact email?', { noticeId: 'OP-1', fast: null });
    expect(chosen).toMatchObject({
      tier: 'deep',
      model: 'claude-opus-5',
      reason: 'lookup:word:no_fast_model',
    });
  });
});

describe('questionWords', () => {
  it('folds case and apostrophes and keeps words whole', () => {
    expect(questionWords(`O${String.fromCharCode(0x2019)}rtacha E-MAIL, TRIP-CS-01`)).toEqual([
      "o'rtacha",
      'e',
      'mail',
      'trip',
      'cs',
      '01',
    ]);
  });
});
