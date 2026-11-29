import { AuthenticationError, InternalServerError } from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import type { ClaudeRequest } from '../claude-client.js';
import { estimateCost } from '../cost.js';
import { createGatewayClaudeClient } from './gateway-client.js';
import { toGatewayRequest, UnsupportedGatewayRequestError } from './gateway-request.js';
import { GatewayAnswer, GatewayStreamError, sseData } from './gateway-stream.js';

const BASE = 'https://gateway.test/v1';

const extraction: ClaudeRequest = {
  model: 'claude-sonnet-5',
  max_tokens: 1000,
  system: [{ type: 'text', text: 'Extract requirements.', cache_control: { type: 'ephemeral' } }],
  messages: [{ role: 'user', content: 'Turnover of USD 2,000,000.' }],
  thinking: { type: 'adaptive' },
  output_config: {
    effort: 'low',
    format: { type: 'json_schema', schema: { type: 'object', required: ['items'] } },
  },
};

function sse(...payloads: readonly string[]): string {
  return `${payloads.map((payload) => `data: ${payload}\n\n`).join('')}: ping\n\ndata: [DONE]\n\n`;
}

const answerStream = sse(
  JSON.stringify({ model: 'claude-sonnet-5', choices: [{ delta: { content: '{"items"' } }] }),
  JSON.stringify({ choices: [{ delta: { content: ':[]}' }, finish_reason: 'stop' }] }),
  JSON.stringify({ choices: [], usage: { prompt_tokens: 1200, completion_tokens: 300 } }),
);

const PRICES = JSON.stringify({
  data: [{ id: 'claude-sonnet-5', pricing: { input_per_1k: 0.003, output_per_1k: 0.003 } }],
});

/** A fetch that answers from a script and records every completion request it was sent. */
function scripted(completions: readonly (() => Response)[]) {
  const sent: string[] = [];
  let next = 0;
  const fetch: typeof globalThis.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith('/models')) {
      return Promise.resolve(new Response(PRICES, { status: 200 }));
    }
    sent.push(typeof init?.body === 'string' ? init.body : '');
    const respond = completions[next];
    next += 1;
    return respond === undefined
      ? Promise.reject(new Error('no scripted answer left'))
      : Promise.resolve(respond());
  };
  return { fetch, sent };
}

describe('toGatewayRequest', () => {
  it('states the schema, asks for JSON mode and drops what a gateway has no knob for', () => {
    const body = toGatewayRequest(extraction);
    expect(body).toMatchObject({
      model: 'claude-sonnet-5',
      max_tokens: 2048,
      stream: true,
      response_format: { type: 'json_object' },
    });
    expect(body).not.toHaveProperty('thinking');
    expect(body).not.toHaveProperty('output_config');
    const [system, user] = body.messages;
    expect(system?.role).toBe('system');
    expect(system?.content).toContain('Extract requirements.');
    expect(system?.content).toContain('{"type":"object","required":["items"]}');
    expect(user).toEqual({ role: 'user', content: 'Turnover of USD 2,000,000.' });
  });

  it('carries tool calls and their results, and refuses a server tool', () => {
    const body = toGatewayRequest({
      model: 'claude-sonnet-5',
      max_tokens: 4000,
      messages: [
        { role: 'user', content: 'Weather?' },
        {
          role: 'assistant',
          content: [
            { type: 'tool_use', id: 'call_1', name: 'weather', input: { city: 'Tashkent' } },
          ],
        },
        {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: 'call_1', content: '31°C' }],
        },
      ],
      tools: [{ name: 'weather', input_schema: { type: 'object' } }],
    });
    expect(body.messages.slice(1)).toEqual([
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'call_1',
            type: 'function',
            function: { name: 'weather', arguments: '{"city":"Tashkent"}' },
          },
        ],
      },
      { role: 'tool', tool_call_id: 'call_1', content: '31°C' },
    ]);
    expect(() =>
      toGatewayRequest({
        ...extraction,
        tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 3 }],
      }),
    ).toThrow(UnsupportedGatewayRequestError);
  });

  it('keeps a mid-conversation system turn as a system message and drops one without text', () => {
    const body = toGatewayRequest({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      messages: [
        { role: 'user', content: 'Summarise the notice.' },
        { role: 'system', content: 'Answer in Uzbek.' },
        { role: 'assistant', content: 'Xulosa.' },
        { role: 'user', content: 'Shorter.' },
        { role: 'system', content: [{ type: 'text', text: 'One sentence.' }] },
        { role: 'assistant', content: 'Qisqa.' },
        { role: 'user', content: 'Thanks.' },
        { role: 'system', output_config: { effort: 'low' } },
      ],
    });
    expect(body.messages).toEqual([
      { role: 'user', content: 'Summarise the notice.' },
      { role: 'system', content: 'Answer in Uzbek.' },
      { role: 'assistant', content: 'Xulosa.' },
      { role: 'user', content: 'Shorter.' },
      { role: 'system', content: 'One sentence.' },
      { role: 'assistant', content: 'Qisqa.' },
      { role: 'user', content: 'Thanks.' },
    ]);
  });
});

describe('sseData', () => {
  it('keeps a character whole when two chunks split it, and an event likewise', async () => {
    const bytes = new TextEncoder().encode(sse('{"t":"o‘zbek ✓"}'));
    // One byte per chunk: every multi-byte character and every line arrives in pieces.
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of bytes) {
          controller.enqueue(Uint8Array.of(byte));
        }
        controller.close();
      },
    });
    const payloads: string[] = [];
    for await (const payload of sseData(body)) {
      payloads.push(payload);
    }
    expect(payloads).toEqual(['{"t":"o‘zbek ✓"}']);
  });
});

describe('GatewayAnswer', () => {
  it('rebuilds text and a tool call streamed in fragments, with the stop reason and usage', () => {
    const deltas: string[] = [];
    const answer = new GatewayAnswer((delta) => deltas.push(delta));
    answer.add({ model: 'claude-sonnet-5', choices: [{ delta: { content: 'Checking' } }] });
    answer.add({
      choices: [
        {
          delta: {
            tool_calls: [{ index: 0, id: 'c1', function: { name: 'weather', arguments: '{"ci' } }],
          },
        },
      ],
    });
    answer.add({
      choices: [
        {
          delta: { tool_calls: [{ index: 0, function: { arguments: 'ty":"Tashkent"}' } }] },
          finish_reason: 'tool_calls',
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    });
    const message = answer.message('claude-sonnet-5', 'gateway.test');
    expect(deltas).toEqual(['Checking']);
    expect(message.model).toBe('gateway.test/claude-sonnet-5');
    expect(message.stop_reason).toBe('tool_use');
    expect(message.content).toEqual([
      { type: 'text', text: 'Checking', citations: null },
      { type: 'tool_use', id: 'c1', name: 'weather', input: { city: 'Tashkent' } },
    ]);
    expect(message.usage).toMatchObject({ input_tokens: 10, output_tokens: 5 });
  });

  it('turns a provider error frame into an error', () => {
    expect(() => {
      new GatewayAnswer().add({ error: { message: 'Upstream provider unavailable', code: 502 } });
    }).toThrow(GatewayStreamError);
  });
});

describe('createGatewayClaudeClient', () => {
  const instant = (): Promise<void> => Promise.resolve();

  it('streams the answer, retries a provider failure and costs it at the gateway price', async () => {
    const { fetch, sent } = scripted([
      () => new Response('error code: 502', { status: 502 }),
      () => new Response(answerStream, { status: 200 }),
    ]);
    const client = createGatewayClaudeClient({
      baseUrl: BASE,
      apiKey: 'k'.repeat(24),
      fetch,
      sleep: instant,
    });
    const message = await client.send(extraction);
    expect(sent).toHaveLength(2);
    expect(message.content).toEqual([{ type: 'text', text: '{"items":[]}', citations: null }]);
    expect(message.stop_reason).toBe('end_turn');
    // 1 500 tokens at $3 per million, the gateway's list rather than Anthropic's.
    expect(
      estimateCost(message.model, {
        inputTokens: 1200,
        outputTokens: 300,
        cacheReadInputTokens: 0,
        cacheCreationInputTokens: 0,
      }),
    ).toBe(0.0045);
  });

  it("raises the SDK's own errors, so failures are classified as Claude's are", async () => {
    const unauthorised = scripted([
      () =>
        new Response(
          JSON.stringify({
            error: { message: 'Missing or invalid API key.', type: 'authentication_error' },
          }),
          { status: 401 },
        ),
    ]);
    const client = createGatewayClaudeClient({
      baseUrl: BASE,
      apiKey: 'k'.repeat(24),
      fetch: unauthorised.fetch,
      sleep: instant,
    });
    await expect(client.send(extraction)).rejects.toBeInstanceOf(AuthenticationError);

    const failing = scripted([
      () =>
        new Response(
          sse(JSON.stringify({ error: { message: 'Upstream provider unavailable', code: 502 } })),
          { status: 200 },
        ),
    ]);
    const midStream = createGatewayClaudeClient({
      baseUrl: BASE,
      apiKey: 'k'.repeat(24),
      fetch: failing.fetch,
      sleep: instant,
    });
    await expect(midStream.send(extraction)).rejects.toBeInstanceOf(InternalServerError);
  });
});
