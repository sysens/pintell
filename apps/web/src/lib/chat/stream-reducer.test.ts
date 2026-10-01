import { ApiRequestError } from '@pintell/api-client';
import type { ChatMessage, ChatSource, ChatStreamEvent, Conversation } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { liveAnswerReducer, settledClaims, type LiveAnswer } from './stream-reducer';

const SOURCE: ChatSource = {
  index: 0,
  type: 'notice',
  noticeId: 'OP00459233',
  documentId: null,
  chunkId: 'chunk_1',
  title: 'Rural roads',
  page: null,
  snippet: 'Bidders shall have completed two contracts…',
  citation: { kind: 'text', chunkId: 'chunk_1', documentId: null, start: 0, end: 40 },
};

const CONVERSATION: Conversation = {
  id: 'conv_1',
  title: 'What experience is required?',
  noticeId: 'OP00459233',
  messageCount: 2,
  createdAt: '2026-09-24T10:00:00Z',
  updatedAt: '2026-09-24T10:00:05Z',
};

const MESSAGE: ChatMessage = {
  id: 'msg_2',
  conversationId: 'conv_1',
  role: 'assistant',
  text: 'Two similar contracts are required.',
  claims: [{ text: 'Two similar contracts are required.', sourceIndexes: [0] }],
  sources: [SOURCE],
  retrieval: 'hybrid',
  degradedReason: null,
  unsupportedClaims: 0,
  createdAt: '2026-09-24T10:00:05Z',
};

function run(events: ChatStreamEvent[]): LiveAnswer | null {
  let state = liveAnswerReducer(null, { type: 'start', question: 'What experience is required?' });
  for (const event of events) {
    state = liveAnswerReducer(state, { type: 'event', event });
  }
  return state;
}

describe('live answer reducer', () => {
  it('follows stages, keeps the reading count and the degraded reason', () => {
    const state = run([
      { event: 'stage', data: { stage: 'retrieving', sources: null, reason: null } },
      {
        event: 'stage',
        data: { stage: 'degraded', sources: null, reason: 'embeddings_unavailable' },
      },
      { event: 'stage', data: { stage: 'reading', sources: 4, reason: null } },
    ]);
    expect(state?.stage).toBe('reading');
    expect(state?.reading).toBe(4);
    expect(state?.degradedReason).toBe('embeddings_unavailable');
  });

  it('replaces the draft at its index and swaps it for the claim when the sentence closes', () => {
    const drafting = run([
      { event: 'sources', data: { sources: [SOURCE] } },
      { event: 'draft', data: { index: 0, text: 'Two' } },
      { event: 'draft', data: { index: 0, text: 'Two similar' } },
    ]);
    expect(drafting?.draft).toEqual({ index: 0, text: 'Two similar' });
    expect(drafting?.sources).toEqual([SOURCE]);

    const claimed = liveAnswerReducer(drafting, {
      type: 'event',
      event: {
        event: 'claim',
        data: { index: 0, claim: { text: 'Two similar contracts.', sourceIndexes: [0] } },
      },
    });
    expect(claimed?.draft).toBeNull();
    expect(claimed?.claims).toEqual([{ text: 'Two similar contracts.', sourceIndexes: [0] }]);
  });

  it('keeps claims in sentence order even when one arrives before the previous one', () => {
    const state = run([
      { event: 'claim', data: { index: 1, claim: { text: 'Second.', sourceIndexes: [0] } } },
      { event: 'draft', data: { index: 0, text: 'Fir' } },
    ]);
    expect(state?.claims).toEqual([undefined, { text: 'Second.', sourceIndexes: [0] }]);
    expect(settledClaims(state?.claims ?? [])).toEqual([{ text: 'Second.', sourceIndexes: [0] }]);
    expect(state?.draft).toEqual({ index: 0, text: 'Fir' });
  });

  it('ends with the stored message and conversation on `answer`, and ignores anything after', () => {
    const done = run([
      { event: 'draft', data: { index: 0, text: 'Two' } },
      { event: 'answer', data: { message: MESSAGE, conversation: CONVERSATION } },
      { event: 'draft', data: { index: 1, text: 'late' } },
    ]);
    expect(done?.status).toBe('done');
    expect(done?.draft).toBeNull();
    expect(done?.message).toBe(MESSAGE);
    expect(done?.conversation).toBe(CONVERSATION);
    expect(done?.claims).toEqual(MESSAGE.claims);
  });

  it('fails on an in-band `error` with its code', () => {
    const failed = run([{ event: 'error', data: { code: 'quota_exhausted', message: null } }]);
    expect(failed?.status).toBe('failed');
    expect(failed?.error?.code).toBe('quota_exhausted');
  });

  it('fails on a transport error with the API code, or service_unavailable otherwise', () => {
    const started = liveAnswerReducer(null, { type: 'start', question: 'q' });
    const refused = liveAnswerReducer(started, {
      type: 'failure',
      error: new ApiRequestError({
        code: 'quota_exhausted',
        status: 429,
        message: 'Quota exhausted',
      }),
    });
    expect(refused?.error?.code).toBe('quota_exhausted');
    const dropped = liveAnswerReducer(started, {
      type: 'failure',
      error: new Error('socket closed'),
    });
    expect(dropped?.error?.code).toBe('service_unavailable');
  });
});
