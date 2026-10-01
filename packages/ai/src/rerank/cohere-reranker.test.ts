import { describe, expect, it } from 'vitest';

import { CohereReranker, type RerankFetch } from './cohere-reranker.js';
import { createReranker } from './create-reranker.js';
import { RerankUnavailable } from './reranker.js';

interface Recorded {
  url: string;
  init: RequestInit;
}

function scripted(reply: (init: RequestInit) => Promise<Response>): {
  fetch: RerankFetch;
  calls: Recorded[];
} {
  const calls: Recorded[] = [];
  return {
    calls,
    fetch: (url, init) => {
      calls.push({ url, init });
      return reply(init);
    },
  };
}

function json(body: object, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    }),
  );
}

const DOCUMENTS = ['Bid security: USD 10,000.', 'Deadline: 1 October.', 'Two similar contracts.'];

async function failure(promise: Promise<readonly number[]>): Promise<RerankUnavailable> {
  const caught = await promise.then(
    () => null,
    (error: Error) => error,
  );
  if (!(caught instanceof RerankUnavailable)) {
    throw new Error('expected a RerankUnavailable');
  }
  return caught;
}

describe('CohereReranker', () => {
  it('asks for every candidate and reassembles the scores by index', async () => {
    const { fetch, calls } = scripted(() =>
      json({
        results: [
          { index: 2, relevance_score: 0.9 },
          { index: 0, relevance_score: 0.4 },
          { index: 1, relevance_score: 0.1 },
        ],
      }),
    );
    const reranker = new CohereReranker({ apiKey: 'key-1', fetch });
    expect(await reranker.score('bid security', DOCUMENTS)).toEqual([0.4, 0.1, 0.9]);
    expect(reranker.name).toBe('cohere:rerank-v3.5');
    expect(calls[0]?.url).toBe('https://api.cohere.com/v2/rerank');
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe('Bearer key-1');
    const body = calls[0]?.init.body;
    expect(typeof body === 'string' ? JSON.parse(body) : null).toEqual({
      model: 'rerank-v3.5',
      query: 'bid security',
      documents: DOCUMENTS,
      top_n: 3,
    });
  });

  it('refuses a reply that leaves a passage unscored instead of padding it', async () => {
    const { fetch } = scripted(() => json({ results: [{ index: 0, relevance_score: 0.4 }] }));
    const error = await failure(new CohereReranker({ apiKey: 'k', fetch }).score('q', DOCUMENTS));
    expect(error.reason).toBe('invalid');
  });

  it('reports a refusal with its status and never the key', async () => {
    const { fetch } = scripted(() => json({ message: 'invalid api token' }, 401));
    const error = await failure(
      new CohereReranker({ apiKey: 'secret-key', fetch }).score('q', DOCUMENTS),
    );
    expect(error.reason).toBe('refused');
    expect(error.message).toContain('401 invalid api token');
    expect(error.message).not.toContain('secret-key');
  });

  it('gives up after its timeout', async () => {
    const { fetch } = scripted(
      (init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
        }),
    );
    const error = await failure(
      new CohereReranker({ apiKey: 'k', fetch, timeoutMs: 20 }).score('q', DOCUMENTS),
    );
    expect(error.reason).toBe('timeout');
  });

  it('stops when the reader goes away', async () => {
    const controller = new AbortController();
    const { fetch } = scripted(
      (init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new Error('aborted'));
          });
          controller.abort();
        }),
    );
    const error = await failure(
      new CohereReranker({ apiKey: 'k', fetch }).score('q', DOCUMENTS, {
        signal: controller.signal,
      }),
    );
    expect(error.reason).toBe('aborted');
  });

  it('treats an unreachable host and an unexpected body as unavailable', async () => {
    const down = scripted(() => Promise.reject(new TypeError('fetch failed')));
    expect(
      (await failure(new CohereReranker({ apiKey: 'k', fetch: down.fetch }).score('q', DOCUMENTS)))
        .reason,
    ).toBe('unreachable');
    const odd = scripted(() => json({ ranking: [] }));
    expect(
      (await failure(new CohereReranker({ apiKey: 'k', fetch: odd.fetch }).score('q', DOCUMENTS)))
        .reason,
    ).toBe('invalid');
  });

  it('does not call out for nothing', async () => {
    const { fetch, calls } = scripted(() => json({ results: [] }));
    expect(await new CohereReranker({ apiKey: 'k', fetch }).score('q', [])).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('createReranker', () => {
  it('builds nothing for `none` and a named Cohere reranker for `cohere`', () => {
    expect(createReranker({ backend: 'none' })).toBeNull();
    expect(
      createReranker({ backend: 'cohere', cohereApiKey: 'k', model: 'rerank-multilingual-v3.0' })
        ?.name,
    ).toBe('cohere:rerank-multilingual-v3.0');
  });

  it('refuses a Cohere backend without its key', () => {
    expect(() => createReranker({ backend: 'cohere', cohereApiKey: ' ' })).toThrow(RangeError);
  });
});
