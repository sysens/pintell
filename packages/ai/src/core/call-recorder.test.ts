import { RateLimitError } from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import { type AiCallRecord, withCallRecorder } from './call-recorder.js';
import type { ClaudeClient, ClaudeMessage, ClaudeRequest } from './claude-client.js';

const request: ClaudeRequest = {
  model: 'claude-sonnet-5',
  max_tokens: 100,
  messages: [{ role: 'user', content: 'Hi' }],
};

function message(overrides: Partial<ClaudeMessage> = {}): ClaudeMessage {
  return {
    content: [{ type: 'text', text: 'Hello', citations: null }],
    model: 'claude-sonnet-5',
    stop_reason: 'end_turn',
    stop_details: null,
    usage: {
      input_tokens: 1000,
      output_tokens: 200,
      cache_creation: null,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
      fallback_credit: null,
      inference_geo: null,
      iterations: null,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: null,
      speed: null,
    },
    ...overrides,
  };
}

function recorded(answer: () => Promise<ClaudeMessage>) {
  const calls: AiCallRecord[] = [];
  const inner: ClaudeClient = { send: answer };
  let clock = 0;
  const client = withCallRecorder(
    inner,
    {
      record: (call) => {
        calls.push(call);
        return Promise.resolve();
      },
    },
    () => (clock += 250),
  );
  return { client, calls };
}

describe('withCallRecorder', () => {
  it('records an answered call with its feature, tokens, cost and time', async () => {
    const { client, calls } = recorded(() => Promise.resolve(message()));
    await client.send(request, { feature: 'extraction' });
    expect(calls).toEqual([
      {
        feature: 'extraction',
        model: 'claude-sonnet-5',
        status: 'ok',
        failure: null,
        detail: null,
        inputTokens: 1000,
        outputTokens: 200,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        // $2 and $10 per million tokens.
        costUsd: 0.004,
        durationMs: 250,
      },
    ]);
  });

  it('records a cut-off answer and a transport failure as failed, and rethrows the error', async () => {
    const full = { ...message().usage, output_tokens: 100 };
    const cut = recorded(() =>
      Promise.resolve(message({ stop_reason: 'max_tokens', usage: full })),
    );
    await cut.client.send(request);
    expect(cut.calls[0]).toMatchObject({
      feature: 'other',
      status: 'failed',
      failure: 'max_tokens',
      detail: 'The answer was cut off at max_tokens: 100 output tokens of 100 asked.',
    });

    const limited = new RateLimitError(429, undefined, 'Too many requests', new Headers());
    const failing = recorded(() => Promise.reject(limited));
    await expect(failing.client.send(request, { feature: 'chat' })).rejects.toBe(limited);
    expect(failing.calls[0]).toMatchObject({
      feature: 'chat',
      model: 'claude-sonnet-5',
      status: 'failed',
      failure: 'rate_limited',
      inputTokens: 0,
      costUsd: 0,
    });
  });
});
