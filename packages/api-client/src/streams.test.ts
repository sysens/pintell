import { ensureError, type ChatStreamEvent, type JsonValue } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { chunkedStream, jsonResponse, recordingFetch, sseResponse } from './__fixtures__/http.js';
import { createApiClient } from './client.js';
import { ApiRequestError } from './errors.js';

function frame(event: string, data: JsonValue): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

const source = {
  index: 0,
  type: 'notice',
  noticeId: 'OP00312345',
  documentId: null,
  chunkId: 'chunk_1',
  title: 'Irrigation design REOI',
  page: null,
  snippet: 'minimum average annual turnover',
  citation: { kind: 'text', chunkId: 'chunk_1', documentId: null, start: 10, end: 41 },
};
const conversation = {
  id: 'conv_1',
  title: 'Turnover requirement',
  noticeId: 'OP00312345',
  messageCount: 2,
  createdAt: '2026-09-24T06:00:00Z',
  updatedAt: '2026-09-24T06:00:05Z',
};
const message = {
  id: 'msg_2',
  conversationId: 'conv_1',
  role: 'assistant',
  text: 'The tender asks for USD 2 million.',
  claims: [{ text: 'The tender asks for USD 2 million.', sourceIndexes: [0] }],
  sources: [source],
  retrieval: 'hybrid',
  degradedReason: null,
  unsupportedClaims: 0,
  createdAt: '2026-09-24T06:00:05Z',
};

function chatClient(response: () => Response) {
  const { fetch, requests } = recordingFetch(response);
  return { client: createApiClient({ baseUrl: 'https://api.test', fetch }), requests };
}

async function drain<T>(events: AsyncIterable<T>): Promise<T[]> {
  const seen: T[] = [];
  for await (const event of events) {
    seen.push(event);
  }
  return seen;
}

async function streamFailure(events: AsyncIterable<ChatStreamEvent>): Promise<ApiRequestError> {
  try {
    await drain(events);
  } catch (error) {
    const failure = ensureError(error);
    if (failure instanceof ApiRequestError) {
      return failure;
    }
    throw failure;
  }
  throw new Error('Expected the stream to fail');
}

describe('streamChat', () => {
  it('yields validated events in order, skipping unknown events and keep-alives', async () => {
    const wire = [
      ': connected\n\n',
      frame('stage', { stage: 'retrieving', sources: null, reason: null }),
      frame('sources', { sources: [source] }),
      frame('usage', { tokens: 12 }),
      frame('draft', { index: 0, text: 'The tender asks' }),
      frame('claim', { index: 0, claim: message.claims[0] ?? null }),
      frame('answer', { message, conversation }),
    ].join('');
    const { client, requests } = chatClient(() => sseResponse([wire.slice(0, 50), wire.slice(50)]));

    const events = await drain(
      client.streamChat({
        question: 'What turnover is required?',
        locale: 'en',
        noticeId: 'OP00312345',
      }),
    );

    expect(events.map((event) => event.event)).toEqual([
      'stage',
      'sources',
      'draft',
      'claim',
      'answer',
    ]);
    expect(requests[0]?.headers.get('accept')).toBe('text/event-stream');
    expect(requests[0]?.url).toBe('https://api.test/v1/chat/stream');
    const last = events.at(-1);
    expect(last?.event === 'answer' && last.data.conversation.id).toBe('conv_1');
  });

  it('stops reading and closes the stream after the terminal event', async () => {
    const upstream = chunkedStream([
      frame('error', { code: 'quota_exhausted', message: null }),
      frame('stage', {}),
    ]);
    const { client } = chatClient(
      () => new Response(upstream.stream, { headers: { 'content-type': 'text/event-stream' } }),
    );

    const events = await drain(client.chat.stream({ question: 'x', locale: 'uz' }));

    expect(events).toEqual([{ event: 'error', data: { code: 'quota_exhausted', message: null } }]);
    expect(upstream.cancelled()).toBe(true);
  });

  it('fails when the stream ends before a terminal event', async () => {
    const { client } = chatClient(() =>
      sseResponse([frame('stage', { stage: 'writing', sources: null, reason: null })]),
    );
    const failure = await streamFailure(client.streamChat({ question: 'x', locale: 'en' }));
    expect(failure.code).toBe('service_unavailable');
    expect(failure.requestId).toBe('req-sse');
  });

  it('fails on an event that breaks the contract', async () => {
    const { client } = chatClient(() =>
      sseResponse([frame('claim', { index: 0, claim: { text: 'x' } })]),
    );
    const failure = await streamFailure(client.streamChat({ question: 'x', locale: 'en' }));
    expect(failure.code).toBe('internal_error');
    expect(failure.fields.some((field) => field.path.startsWith('data.claim'))).toBe(true);
  });

  it('fails when the server answers with something other than an event stream', async () => {
    const { client } = chatClient(() => jsonResponse({ ok: true }));
    const failure = await streamFailure(client.streamChat({ question: 'x', locale: 'en' }));
    expect(failure.code).toBe('internal_error');
  });

  it('maps a refused stream to the error envelope', async () => {
    const { client } = chatClient(() =>
      jsonResponse(
        { error: { code: 'quota_exhausted', message: 'Monthly allowance used.', status: 429 } },
        { status: 429 },
      ),
    );
    const failure = await streamFailure(client.streamChat({ question: 'x', locale: 'en' }));
    expect(failure.code).toBe('quota_exhausted');
  });
});

describe('chat.ask', () => {
  it('posts the question and returns the validated stored answer', async () => {
    const { client, requests } = chatClient(() => jsonResponse({ message, conversation }));
    const answer = await client.chat.ask({
      question: 'What turnover?',
      locale: 'en',
      category: 'consulting',
    });
    expect(answer.conversation.id).toBe('conv_1');
    expect(answer.message.claims).toHaveLength(1);
    expect(requests[0]?.method).toBe('POST');
    expect(requests[0]?.url).toBe('https://api.test/v1/chat');
    expect(requests[0]?.body).toContain('"category":"consulting"');
  });

  it('rejects an answer that breaks the contract', async () => {
    const { client } = chatClient(() => jsonResponse({ message }));
    await expect(client.chat.ask({ question: 'x', locale: 'en' })).rejects.toMatchObject({
      code: 'internal_error',
    });
  });
});

describe('streamTorLetter', () => {
  it('streams drafts and the finished letter', async () => {
    const letter = {
      locale: 'en',
      subject: 'Request for the Terms of Reference',
      body: 'Dear Sir or Madam, …',
      recipient: { name: null, organization: 'PIU', email: 'piu@example.uz' },
    };
    const { fetch, requests } = recordingFetch(() =>
      sseResponse([
        frame('draft', { delta: 'Dear ' }),
        frame('draft', { delta: 'Sir' }),
        frame('letter', letter),
      ]),
    );
    const client = createApiClient({ baseUrl: 'https://api.test', fetch });

    const events = await drain(client.streamTorLetter('OP00312345', { locale: 'en' }));

    expect(events.map((event) => event.event)).toEqual(['draft', 'draft', 'letter']);
    expect(requests[0]?.url).toBe('https://api.test/v1/tenders/OP00312345/tor-request-letter');
    expect(requests[0]?.body).toBe('{"locale":"en"}');
  });
});
