import { afterEach, describe, expect, it, vi } from 'vitest';

import { GEMINI_API_VERSION } from '../core/gemini-api-version.js';
import { createGeminiEmbedder } from './create-gemini-embedder.js';
import { EMBEDDING_DIMENSIONS, GEMINI_EMBEDDING_MODEL } from './gemini-embedder.js';

interface SentRequest {
  readonly url: string;
  readonly body: string;
}

/** Answers every request the SDK sends with one embedding per text, and keeps what was sent. */
function recordRequests(): SentRequest[] {
  const sent: SentRequest[] = [];
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const body = typeof init?.body === 'string' ? init.body : '';
    sent.push({ url, body });
    const texts = (body.match(/"content"/g) ?? ['']).length;
    const values = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.5);
    return Promise.resolve(
      new Response(
        JSON.stringify({ embeddings: Array.from({ length: texts }, () => ({ values })) }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
  });
  return sent;
}

describe('createGeminiEmbedder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('calls the API version the stored vectors were made with, whatever the SDK defaults to', async () => {
    const sent = recordRequests();
    const embedder = createGeminiEmbedder({ apiKey: 'test-key-for-the-version-check' });

    const vector = await embedder.embedQuery('rural roads');

    expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(sent).toHaveLength(1);
    const [request] = sent;
    expect(request?.url).toContain(`/${GEMINI_API_VERSION}/models/${GEMINI_EMBEDDING_MODEL}:`);
    expect(request?.url).not.toMatch(/\/v1\/models\//);
    expect(request?.body).toContain(`"outputDimensionality":${String(EMBEDDING_DIMENSIONS)}`);
  });

  it('reports itself as not configured without a key, and sends nothing', async () => {
    const sent = recordRequests();
    const embedder = createGeminiEmbedder({ apiKey: '  ' });

    await expect(embedder.embedQuery('rural roads')).rejects.toMatchObject({
      reason: 'not_configured',
    });
    expect(sent).toHaveLength(0);
  });
});
