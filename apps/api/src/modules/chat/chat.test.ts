import type { ClaudeSendOptions } from '@pintell/ai';
import { chatStreamEventSchema } from '@pintell/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import { decodeCursor, encodeCursor } from '../member/cursor.js';
import { message, ScriptedClaude } from '../models/testing/claude-fakes.js';
import { titleFrom } from './chat-view.js';
import { collect, hit, names } from './testing/chat-fakes.js';
import { ANSWER, cachedAnswer, type ChatHarness, chatHarness } from './testing/chat-harness.js';

describe('chat orchestration', () => {
  let h: ChatHarness;

  beforeEach(() => {
    h = chatHarness();
  });

  it('streams stages, sources, drafts and claims, then the stored answer; settles real usage', async () => {
    const claude = new ScriptedClaude([message(ANSWER, { input: 1500, output: 120 })]);
    const events = await collect(
      h.orchestrator(claude).run(h.turn(claude), new AbortController().signal),
    );
    events.forEach((event) => chatStreamEventSchema.parse(event));
    const sequence = names(events);
    expect(sequence.slice(0, 5)).toEqual([
      'stage:retrieving',
      'stage:degraded',
      'stage:reading',
      'sources',
      'stage:writing',
    ]);
    expect(sequence).toContain('draft');
    expect(sequence.filter((name) => name === 'claim')).toHaveLength(1);
    expect(sequence.at(-1)).toBe('answer');
    const answer = events.at(-1);
    expect(answer?.event === 'answer' && answer.data.message.claims).toEqual([
      { text: 'The bid security is USD 10,000.', sourceIndexes: [0] },
    ]);
    expect(answer?.event === 'answer' && answer.data.message.unsupportedClaims).toBe(1);
    expect(answer?.event === 'answer' && answer.data.message.unanswered).toBeNull();
    expect(h.ledger.reserved).toEqual([1000 + 8000]);
    expect(h.ledger.settled).toEqual([{ inputTokens: 1500, outputTokens: 120 }]);
    expect(h.ledger.released).toBe(0);
    expect(h.retriever.inputs[0]).toMatchObject({
      limit: 16,
      preferOpen: false,
      filters: { organizationId: 'org_1', noticeId: 'OP00001' },
    });
    expect(h.conversations.turns[0]?.title).toBe('What is the bid security?');
    expect(h.conversations.turns[0]?.answer).toMatchObject({ routeTier: 'deep', cacheTier: null });
    expect(h.cache.stored[0]).toMatchObject({
      standalone: true,
      degradedReason: 'embeddings_unavailable',
    });
  });

  it('withdraws the draft of a claim whose citations all failed', async () => {
    const claude = new ScriptedClaude([message(ANSWER)]);
    const events = await collect(
      h.orchestrator(claude).run(h.turn(claude), new AbortController().signal),
    );
    const drafts = events.filter((event) => event.event === 'draft' && event.data.index === 1);
    expect(drafts.at(-1)).toEqual({ event: 'draft', data: { index: 1, text: '' } });
  });

  it('reports a failed answer in-band and still settles what the model billed', async () => {
    const claude = new ScriptedClaude([
      message('{"claims":[', { stopReason: 'max_tokens', output: 8000 }),
    ]);
    const events = await collect(
      h.orchestrator(claude).run(h.turn(claude), new AbortController().signal),
    );
    expect(events.at(-1)).toEqual({
      event: 'error',
      data: { code: 'internal_error', message: null },
    });
    expect(h.ledger.settled).toEqual([{ inputTokens: 1000, outputTokens: 8000 }]);
    expect(h.conversations.turns).toEqual([]);
  });

  it('settles the estimate and the streamed text when the reader goes away mid-answer', async () => {
    const controller = new AbortController();
    const claude = new ScriptedClaude([
      (options: ClaudeSendOptions) => {
        options.onText?.('{"claims":[{"text":"The bid security is');
        return new Promise((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => {
            reject(new Error('stream aborted'));
          });
        });
      },
    ]);
    const stream = h.orchestrator(claude).run(h.turn(claude), controller.signal);
    for await (const event of stream) {
      if (event.event === 'draft') {
        break;
      }
    }
    controller.abort();
    expect(h.ledger.settled).toHaveLength(1);
    expect(h.ledger.settled[0]?.inputTokens).toBe(1000);
    expect(h.ledger.settled[0]?.outputTokens).toBeGreaterThan(0);
    expect(h.ledger.released).toBe(0);
  });

  it('replays a cached answer without a model call or a reservation', async () => {
    h.cache.hitWith = cachedAnswer();
    const claude = new ScriptedClaude([]);
    const events = await collect(
      h.orchestrator(claude).run(h.turn(claude), new AbortController().signal),
    );
    expect(names(events)).toEqual([
      'stage:retrieving',
      'stage:reading',
      'sources',
      'claim',
      'answer',
    ]);
    expect(claude.requests).toHaveLength(0);
    expect(h.retriever.inputs).toHaveLength(0);
    expect(h.ledger.reserved).toEqual([]);
    expect(h.ledger.released).toBe(0);
    expect(h.conversations.turns[0]?.answer).toMatchObject({ cacheTier: 'exact', inputTokens: 0 });
  });

  it('answers "nothing found" without a model or a reservation when nothing is found', async () => {
    h.retriever.response = { ...h.retriever.response, hits: [] };
    const claude = new ScriptedClaude([]);
    // Unscoped: a tender's radar is a record of its own, so a scoped turn always has one.
    const unscoped = h.turn(claude, {
      noticeId: null,
      body: { question: 'What is the bid security?', locale: 'en' },
    });
    const events = await collect(
      h.orchestrator(claude).run(unscoped, new AbortController().signal),
    );
    expect(names(events)).toEqual([
      'stage:retrieving',
      'stage:degraded',
      'stage:reading',
      'stage:empty',
      'answer',
    ]);
    expect(h.ledger.reserved).toEqual([]);
  });

  it('never looks a follow-up up in the answer cache and prefers open tenders when unscoped', async () => {
    const claude = new ScriptedClaude([message(ANSWER)]);
    const followUp = h.turn(claude, {
      noticeId: null,
      history: [
        { role: 'user', text: 'Which tenders are open?' },
        { role: 'assistant', text: 'Two.' },
      ],
    });
    await collect(h.orchestrator(claude).run(followUp, new AbortController().signal));
    expect(h.cache.lookups).toHaveLength(0);
    expect(h.retriever.inputs[0]?.preferOpen).toBe(true);
    expect(h.cache.stored[0]?.standalone).toBe(false);
  });

  it('marks an answer read from the organization’s own upload, so the shared cache refuses it', async () => {
    h.retriever.response = {
      ...h.retriever.response,
      hits: [
        {
          ...hit('77777777-7777-4777-8777-777777777777', 'OP00001', 'Our bid bond.'),
          isPrivate: true,
        },
      ],
    };
    const claude = new ScriptedClaude([message(ANSWER)]);
    await collect(h.orchestrator(claude).run(h.turn(claude), new AbortController().signal));
    expect(h.cache.stored[0]?.readsPrivate).toBe(true);
  });

  it('lets a public-only answer through to the cache rules', async () => {
    const claude = new ScriptedClaude([message(ANSWER)]);
    await collect(h.orchestrator(claude).run(h.turn(claude), new AbortController().signal));
    expect(h.cache.stored[0]?.readsPrivate).toBe(false);
  });
});

describe('chat view helpers', () => {
  it('titles a conversation from its first question, cut at a word', () => {
    expect(titleFrom('  What   is the\nbid security?  ')).toBe('What is the bid security?');
    const long = titleFrom('word '.repeat(40));
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith('…')).toBe(true);
  });

  it('round-trips a cursor to the microsecond and refuses one it did not mint', () => {
    const id = '44444444-4444-4444-8444-444444444444';
    const cursor = { at: '2026-09-24T10:00:00.570181Z', id };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(decodeCursor(undefined)).toBeNull();
    // Nothing but an instant PostgreSQL will take reaches the query: a date the
    // calendar does not have would fail there, as a 500.
    for (const forged of [
      'not-a-cursor',
      encodeCursor({ at: '2026-02-30T10:00:00Z', id }),
      encodeCursor({ at: "2026-09-24'; drop table users; --", id }),
      encodeCursor({ at: cursor.at, id: 'org_acme' }),
    ]) {
      expect(() => decodeCursor(forged)).toThrow(expect.objectContaining({ code: 'invalid' }));
    }
  });
});
