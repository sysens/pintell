import { ApiError, type EmbedContentParameters, EmbedContentResponse } from '@google/genai';
import { describe, expect, it } from 'vitest';

import { batched, EmbeddingUnavailable } from './embedder.js';
import {
  type GeminiEmbedClient,
  GeminiEmbedder,
  type GeminiEmbedderOptions,
} from './gemini-embedder.js';

const DIMS = 4;

/** Each text embeds to [n, 0, 0, 0] where n is its leading number, so order is checkable. */
function vectorFor(text: string): number[] {
  return [Number.parseInt(text, 10) || 0, 0, 0, 0];
}

function response(vectors: number[][]): EmbedContentResponse {
  const result = new EmbedContentResponse();
  result.embeddings = vectors.map((values) => ({ values }));
  return result;
}

type Step = 'ok' | 'short' | 'wide' | Error;

class FakeGemini implements GeminiEmbedClient {
  readonly calls: EmbedContentParameters[] = [];
  constructor(
    private readonly steps: Step[] = [],
    private readonly delays: (index: number) => number = () => 0,
  ) {}

  async embedContent(params: EmbedContentParameters): Promise<EmbedContentResponse> {
    const index = this.calls.length;
    this.calls.push(params);
    await new Promise((resolve) => setTimeout(resolve, this.delays(index)));
    const step = this.steps[index] ?? 'ok';
    if (step instanceof Error) {
      throw step;
    }
    const texts = Array.isArray(params.contents) ? params.contents.map(String) : [];
    const vectors = texts.map(vectorFor);
    return response(
      step === 'short'
        ? vectors.slice(1)
        : step === 'wide'
          ? vectors.map((v) => [...v, 0])
          : vectors,
    );
  }
}

function embedder(client: FakeGemini | null, options: Partial<GeminiEmbedderOptions> = {}) {
  const clock = { now: 0 };
  const sleeps: number[] = [];
  const instance = new GeminiEmbedder(
    client,
    { dimensions: DIMS, normalize: false, backoffBaseMs: 1000, ...options },
    {
      now: () => clock.now,
      sleep: (ms) => {
        sleeps.push(ms);
        clock.now += ms;
        return Promise.resolve();
      },
      random: () => 0,
    },
  );
  return { instance, sleeps, clock };
}

const texts = (count: number) =>
  Array.from({ length: count }, (_, index) => `${String(index + 1)} text`);

describe('GeminiEmbedder', () => {
  it('batches, keeps order and embeds documents and queries with their own task types', async () => {
    const client = new FakeGemini();
    const { instance } = embedder(client, { batchSize: 100 });
    const vectors = await instance.embedDocuments(texts(250));
    expect(
      client.calls.map((call) => (Array.isArray(call.contents) ? call.contents.length : 0)),
    ).toEqual([100, 100, 50]);
    expect(vectors.map((vector) => vector[0])).toEqual(texts(250).map((_, index) => index + 1));
    expect(client.calls[0]?.config).toMatchObject({
      taskType: 'RETRIEVAL_DOCUMENT',
      outputDimensionality: DIMS,
    });
    await instance.embedQuery('7 question');
    expect(client.calls.at(-1)?.config?.taskType).toBe('RETRIEVAL_QUERY');
  });

  it('preserves order when concurrent batches finish out of order', async () => {
    const client = new FakeGemini([], (index) => (index === 0 ? 30 : 0));
    const { instance } = embedder(client, { batchSize: 10, concurrency: 4 });
    const vectors = await instance.embedDocuments(texts(40));
    expect(vectors.map((vector) => vector[0])).toEqual(texts(40).map((_, index) => index + 1));
  });

  it('paces texts per minute, not calls — the legacy limiter spent the quota 11 times over', async () => {
    const client = new FakeGemini();
    const { instance, sleeps } = embedder(client, { batchSize: 100, textsPerMinute: 100 });
    await instance.embedDocuments(texts(100));
    await instance.embedDocuments(texts(10));
    expect(sleeps).toEqual([60_000]);

    const flush = embedder(new FakeGemini(), { batchSize: 100, textsPerMinute: 90 });
    await flush.instance.embedDocuments(texts(1_125));
    // Twelve calls, but paced by the 1,125 texts: every text after the first batch waits its share.
    expect(flush.clock.now).toBeCloseTo(((1_125 - 25) * 60_000) / 90, 6);
  });

  it('replaces an empty text instead of shifting every later vector, and bounds long ones', async () => {
    const client = new FakeGemini();
    const { instance } = embedder(client, { maxChars: 5 });
    await instance.embedDocuments(['  ', '123456789']);
    expect(client.calls[0]?.contents).toEqual([' ', '12345']);
  });

  it('throws a typed error when a batch comes back short or the wrong width', async () => {
    await expect(
      embedder(new FakeGemini(['short'])).instance.embedDocuments(texts(3)),
    ).rejects.toMatchObject({
      reason: 'shape_mismatch',
    });
    await expect(
      embedder(new FakeGemini(['wide'])).instance.embedDocuments(texts(3)),
    ).rejects.toBeInstanceOf(EmbeddingUnavailable);
  });

  it('retries transient failures with backoff, and fails at once on a bad request', async () => {
    const flaky = new FakeGemini([
      new ApiError({ message: 'quota', status: 429 }),
      new TypeError('fetch failed'),
    ]);
    const retried = embedder(flaky);
    await expect(retried.instance.embedDocuments(texts(2))).resolves.toHaveLength(2);
    expect(retried.sleeps).toEqual([1000, 2000]);

    const bad = new FakeGemini([new ApiError({ message: 'bad key', status: 400 })]);
    await expect(embedder(bad).instance.embedDocuments(texts(2))).rejects.toMatchObject({
      reason: 'failed',
    });
    expect(bad.calls).toHaveLength(1);
  });

  it('gives up after the retry ceiling', async () => {
    const down = new FakeGemini(
      Array.from({ length: 10 }, () => new ApiError({ message: 'down', status: 503 })),
    );
    await expect(
      embedder(down, { maxRetries: 2 }).instance.embedDocuments(texts(1)),
    ).rejects.toMatchObject({
      reason: 'failed',
    });
    expect(down.calls).toHaveLength(3);
  });

  it('refuses without a client instead of returning empty vectors', async () => {
    await expect(embedder(null).instance.embedQuery('q')).rejects.toMatchObject({
      reason: 'not_configured',
    });
  });

  it('normalises vectors to unit length when asked', async () => {
    const { instance } = embedder(new FakeGemini(), { normalize: true });
    const [vector] = await instance.embedDocuments(['3 text']);
    expect(vector).toEqual([1, 0, 0, 0]);
  });

  it('reports a cancelled request as aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const client = new FakeGemini([Object.assign(new Error('aborted'), { name: 'AbortError' })]);
    await expect(
      embedder(client).instance.embedDocuments(texts(1), { signal: controller.signal }),
    ).rejects.toMatchObject({
      reason: 'aborted',
    });
  });
});

describe('batched', () => {
  it('slices in order and rejects a nonsensical size', () => {
    expect(batched([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(() => batched([1], 0)).toThrow(RangeError);
  });
});
