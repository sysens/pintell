import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  RateLimitError,
} from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import { message, refusal, ScriptedClaude, textBlock } from '../__fixtures__/claude.js';
import { callClaude, classifySdkError, messageText } from './claude-call.js';
import type { ClaudeRequest } from './claude-client.js';
import { isTransientFailure } from './failure.js';
import { modelSettings } from './models.js';
import { buildClaudeRequest } from './request.js';

const REQUEST: ClaudeRequest = buildClaudeRequest({
  settings: modelSettings({ effort: 'low', maxTokens: 4000 }),
  system: 'You are a test.',
  messages: [{ role: 'user', content: 'hello' }],
});

const OPTIONS = { promptVersion: 'test-v1', now: () => 0 };

describe('callClaude', () => {
  it('returns the text, the usage and the cost of a completed answer', async () => {
    const client = new ScriptedClaude([message('{"ok":true}', { input: 1400, output: 260 })]);
    const result = await callClaude(client, REQUEST, OPTIONS);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.text).toBe('{"ok":true}');
    expect(result.meta).toMatchObject({
      model: 'claude-opus-5',
      promptVersion: 'test-v1',
      stopReason: 'end_turn',
      costUsd: 0.0135,
      fallbackUsed: false,
    });
  });

  it('reports a refusal before reading any content, with its usage', async () => {
    const result = await callClaude(new ScriptedClaude([refusal()]), REQUEST, OPTIONS);
    expect(result).toMatchObject({ ok: false, reason: 'refused' });
    expect(result.ok ? null : result.meta?.stopReason).toBe('refusal');
  });

  it('treats a truncated answer as a failure, not as a short answer', async () => {
    const truncated = message('{"claims": [{"text": "cut', { stopReason: 'max_tokens' });
    const result = await callClaude(new ScriptedClaude([truncated]), REQUEST, OPTIONS);
    expect(result).toMatchObject({ ok: false, reason: 'max_tokens' });
  });

  it('says how much of the asked budget a cut-off answer got', async () => {
    // A gateway that stops below what was asked shows as such, not as a long answer.
    const request = { ...REQUEST, max_tokens: 16_000 };
    const cut = message('{"claims": [', { stopReason: 'max_tokens', output: 8192 });
    const result = await callClaude(new ScriptedClaude([cut]), request, OPTIONS);
    expect(result).toMatchObject({
      ok: false,
      reason: 'max_tokens',
      message: 'The answer was cut off at max_tokens: 8192 output tokens of 16000 asked.',
    });
  });

  it('reports a response with no text block as empty', async () => {
    const result = await callClaude(new ScriptedClaude([message(null)]), REQUEST, OPTIONS);
    expect(result).toMatchObject({ ok: false, reason: 'empty_response' });
  });

  it('turns transport failures into data', async () => {
    const failures: [Error, string][] = [
      [new RateLimitError(429, undefined, 'slow down', new Headers()), 'rate_limited'],
      [new InternalServerError(529, undefined, 'overloaded', new Headers()), 'overloaded'],
      [new InternalServerError(500, undefined, 'boom', new Headers()), 'server_error'],
      [new AuthenticationError(401, undefined, 'bad key', new Headers()), 'authentication'],
      [new BadRequestError(400, undefined, 'bad', new Headers()), 'bad_request'],
      [new APIConnectionTimeoutError({ message: 'timed out' }), 'timeout'],
      [new APIConnectionError({ message: 'reset' }), 'connection'],
      [new APIUserAbortError({ message: 'aborted' }), 'aborted'],
    ];
    for (const [error, reason] of failures) {
      const result = await callClaude(new ScriptedClaude([error]), REQUEST, OPTIONS);
      expect(result, reason).toMatchObject({ ok: false, reason, meta: null });
    }
    expect(isTransientFailure('rate_limited')).toBe(true);
    expect(isTransientFailure('authentication')).toBe(false);
  });

  it('lets a programmer error surface instead of recording it as an outage', async () => {
    await expect(
      callClaude(new ScriptedClaude([new TypeError('bug in our code')]), REQUEST, OPTIONS),
    ).rejects.toThrow('bug in our code');
    expect(classifySdkError(new Error('plain'))).toBeNull();
  });

  it('streams text deltas to the listener and returns the same text', async () => {
    const seen: string[] = [];
    const result = await callClaude(new ScriptedClaude([message('streamed answer')]), REQUEST, {
      ...OPTIONS,
      onText: (delta) => seen.push(delta),
    });
    expect(seen.join('')).toBe('streamed answer');
    expect(result.ok && result.text).toBe('streamed answer');
  });
});

describe('messageText', () => {
  it('joins every text block and skips the rest', () => {
    const joined = messageText({
      content: [
        { type: 'thinking', thinking: '', signature: 'sig' },
        textBlock('{"a":'),
        {
          type: 'fallback',
          from: { model: 'claude-opus-5' },
          to: { model: 'claude-opus-4-8' },
          trigger: { type: 'refusal', category: 'cyber' },
        },
        textBlock('1}'),
      ],
    });
    expect(joined).toBe('{"a":1}');
  });
});

describe('buildClaudeRequest', () => {
  it('caches the frozen system prompt and sets adaptive thinking, effort and fallbacks', () => {
    expect(REQUEST.system).toEqual([
      { type: 'text', text: 'You are a test.', cache_control: { type: 'ephemeral' } },
    ]);
    expect(REQUEST.thinking).toEqual({ type: 'adaptive' });
    expect(REQUEST.output_config).toEqual({ effort: 'low' });
    expect(REQUEST.fallbacks).toBe('default');
    expect(REQUEST.betas).toEqual(['server-side-fallback-2026-07-01']);
  });

  it('drops the knobs a model does not accept, never the schema', () => {
    const haiku = buildClaudeRequest({
      settings: modelSettings({ model: 'claude-haiku-4-5', effort: 'low', maxTokens: 2000 }),
      system: 'x',
      messages: [{ role: 'user', content: 'y' }],
      format: { type: 'object', properties: {}, required: [], additionalProperties: false },
    });
    expect(haiku.thinking).toBeUndefined();
    expect(haiku.fallbacks).toBeUndefined();
    expect(haiku.betas).toBeUndefined();
    expect(haiku.output_config).toEqual({
      format: {
        type: 'json_schema',
        schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
      },
    });
  });

  it('honours a caller that turns the refusal fallback off', () => {
    const request = buildClaudeRequest({
      settings: modelSettings({ effort: 'low', maxTokens: 10, refusalFallback: false }),
      system: 'x',
      messages: [{ role: 'user', content: 'y' }],
    });
    expect(request.fallbacks).toBeUndefined();
  });
});
