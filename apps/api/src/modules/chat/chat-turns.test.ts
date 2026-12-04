import type { Reranker } from '@pintell/ai/rerank';
import {
  chatAnswerSchema,
  type ChatStreamEvent,
  chatStreamEventSchema,
  ensureError,
} from '@pintell/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import { message, ScriptedClaude } from '../models/testing/claude-fakes.js';
import { turnFailure } from './chat-turn.js';
import { collect, hit, names } from './testing/chat-fakes.js';
import { ANSWER, cachedAnswer, type ChatHarness, chatHarness } from './testing/chat-harness.js';

/** The events a stream yielded before it threw, and what it threw. */
async function drain(
  events: AsyncIterable<ChatStreamEvent>,
): Promise<{ seen: ChatStreamEvent[]; error: Error | null }> {
  const seen: ChatStreamEvent[] = [];
  try {
    for await (const event of events) {
      seen.push(event);
    }
    return { seen, error: null };
  } catch (caught) {
    return { seen, error: ensureError(caught) };
  }
}

const EXHAUSTED = new AppError('quota_exhausted', 429, undefined, { retryAfterSeconds: 60 });

describe('chat turns and the quota', () => {
  let h: ChatHarness;

  beforeEach(() => {
    h = chatHarness();
  });

  it('still answers an organization past its allowance from the answer cache', async () => {
    h.ledger.refuse = EXHAUSTED;
    h.cache.hitWith = cachedAnswer();
    const claude = new ScriptedClaude([]);
    const events = await collect(
      h.orchestrator(claude).run(h.turn(claude), new AbortController().signal),
    );
    expect(names(events).at(-1)).toBe('answer');
    expect(h.ledger.reserved).toEqual([]);
  });

  it('refuses with the quota error only once a model call is needed, before any source', async () => {
    h.ledger.refuse = EXHAUSTED;
    const claude = new ScriptedClaude([]);
    const { seen, error } = await drain(
      h.orchestrator(claude).run(h.turn(claude), new AbortController().signal),
    );
    expect(error).toMatchObject({ code: 'quota_exhausted', status: 429 });
    expect(names(seen)).toEqual(['stage:retrieving', 'stage:degraded', 'stage:reading']);
    expect(claude.requests).toHaveLength(0);
    expect(h.conversations.turns).toEqual([]);
  });

  it('answers "nothing found" to an exhausted organization without refusing', async () => {
    h.ledger.refuse = EXHAUSTED;
    h.retriever.response = { ...h.retriever.response, hits: [] };
    const events = await collect(
      h.orchestrator(null).run(h.turn(null), new AbortController().signal),
    );
    expect(names(events).at(-1)).toBe('answer');
  });
});

describe('chat without a model', () => {
  let h: ChatHarness;

  beforeEach(() => {
    h = chatHarness();
  });

  it('returns the passages found, unwritten and marked, and charges nothing', async () => {
    const events = await collect(
      h.orchestrator(null).run(h.turn(null), new AbortController().signal),
    );
    events.forEach((event) => chatStreamEventSchema.parse(event));
    expect(names(events)).toEqual([
      'stage:retrieving',
      'stage:degraded',
      'stage:reading',
      'sources',
      'answer',
    ]);
    const answer = events.at(-1);
    // The unwritten reason takes the stored reason's place; the lexical mode still shows.
    expect(answer?.event === 'answer' && answer.data.message).toMatchObject({
      claims: [],
      unanswered: 'model_unavailable',
      degradedReason: null,
      retrieval: 'lexical',
    });
    // The passage, then the tender's radar record (here: a bank the radar does not cover).
    expect(
      answer?.event === 'answer' && answer.data.message.sources.map((source) => source.citation),
    ).toMatchObject([{ kind: 'text' }, { kind: 'record', noticeId: 'OP00001', section: 'radar' }]);
    expect(h.conversations.turns[0]?.answer).toMatchObject({
      degradedReason: 'model_unavailable',
      retrieval: 'lexical',
      model: null,
    });
    expect(h.ledger.reserved).toEqual([]);
    expect(h.cache.stored).toEqual([]);
  });
});

describe('what a turn retrieves', () => {
  let h: ChatHarness;

  beforeEach(() => {
    h = chatHarness();
  });

  it('searches a short follow-up together with the question before it', async () => {
    const claude = new ScriptedClaude([message(ANSWER)]);
    const followUp = h.turn(claude, {
      body: { question: 'And the deadline?', locale: 'en' },
      history: [
        { role: 'user', text: 'What does the Tashkent water tender require?' },
        { role: 'assistant', text: 'Two similar contracts.' },
      ],
    });
    await collect(h.orchestrator(claude).run(followUp, new AbortController().signal));
    expect(h.retriever.inputs[0]?.query).toBe(
      'What does the Tashkent water tender require? And the deadline?',
    );
    const prompt = JSON.stringify(claude.requests[0]?.messages.at(-1));
    expect(prompt).toContain('Question: And the deadline?');
  });

  it('searches with English keyword queries when the question has no embedding', async () => {
    const claude = new ScriptedClaude([message(ANSWER)]);
    const asked: string[] = [];
    const searchTerms = (question: string) => {
      asked.push(question);
      return Promise.resolve(['bid security', 'bid guarantee']);
    };
    const turn = h.turn(claude, { body: { question: 'Kafolat summasi qancha?', locale: 'uz' } });
    await collect(h.orchestrator(claude, { searchTerms }).run(turn, new AbortController().signal));
    expect(asked).toEqual(['Kafolat summasi qancha?']);
    expect(h.retriever.inputs[0]).toMatchObject({
      query: 'Kafolat summasi qancha?',
      alternatives: ['bid security', 'bid guarantee'],
    });
  });

  it('scopes retrieval and the cache to the sector asked about', async () => {
    const claude = new ScriptedClaude([message(ANSWER)]);
    const scoped = h.turn(claude, {
      body: { question: 'Who won IT contracts?', locale: 'en', category: 'it' },
      noticeId: null,
    });
    await collect(h.orchestrator(claude).run(scoped, new AbortController().signal));
    expect(h.retriever.inputs[0]?.filters).toEqual({ organizationId: 'org_1', category: 'it' });
    expect(h.cache.lookups[0]?.scope).toEqual({ locale: 'en', noticeId: null, category: 'it' });
  });

  it('lets a configured reranker reorder and cut the passages before the model reads them', async () => {
    h.retriever.response = {
      ...h.retriever.response,
      hits: [
        hit('11111111-1111-4111-8111-111111111111', 'OP00001', 'Deadline: 1 October.'),
        hit('22222222-2222-4222-8222-222222222222', 'OP00002', 'Bid security: USD 10,000.'),
      ],
    };
    const reranker: Reranker = {
      name: 'scripted',
      score: (_query, documents) => Promise.resolve(documents.map((_, index) => index)),
    };
    const claude = new ScriptedClaude([message(ANSWER)]);
    const events = await collect(
      h
        .orchestrator(claude, { reranker, env: { RERANK_TOP_N: '1' } })
        .run(h.turn(claude, { noticeId: null }), new AbortController().signal),
    );
    const sources = events.find((event) => event.event === 'sources');
    expect(sources?.event === 'sources' && sources.data.sources.map((s) => s.noticeId)).toEqual([
      'OP00002',
    ]);
  });

  it('keeps retrieval order when the reranker fails', async () => {
    const reranker: Reranker = {
      name: 'down',
      score: () => Promise.reject(new Error('503')),
    };
    const claude = new ScriptedClaude([message(ANSWER)]);
    const events = await collect(
      h.orchestrator(claude, { reranker }).run(h.turn(claude), new AbortController().signal),
    );
    expect(names(events).at(-1)).toBe('answer');
  });
});

describe('the non-streaming turn', () => {
  let h: ChatHarness;

  beforeEach(() => {
    h = chatHarness();
  });

  it('returns the stored answer and its thread', async () => {
    const claude = new ScriptedClaude([message(ANSWER)]);
    const answer = chatAnswerSchema.parse(
      await h.orchestrator(claude).complete(h.turn(claude), new AbortController().signal),
    );
    expect(answer.message.claims).toHaveLength(1);
    expect(answer.conversation.id).toBe('44444444-4444-4444-8444-444444444444');
    expect(h.ledger.settled).toHaveLength(1);
  });

  it('refuses with 429 when the allowance is spent and a model is needed', async () => {
    h.ledger.refuse = EXHAUSTED;
    const claude = new ScriptedClaude([]);
    await expect(
      h.orchestrator(claude).complete(h.turn(claude), new AbortController().signal),
    ).rejects.toMatchObject({ code: 'quota_exhausted', status: 429 });
  });

  it('turns an in-band model failure into its HTTP error', async () => {
    const claude = new ScriptedClaude([message('{"claims":[', { stopReason: 'max_tokens' })]);
    await expect(
      h.orchestrator(claude).complete(h.turn(claude), new AbortController().signal),
    ).rejects.toMatchObject({ code: 'internal_error', status: 500 });
    expect(turnFailure({ code: 'service_unavailable', message: null })).toMatchObject({
      status: 503,
      retryAfterSeconds: 5,
    });
    expect(turnFailure({ code: 'feature_disabled', message: null }).status).toBe(503);
  });
});
