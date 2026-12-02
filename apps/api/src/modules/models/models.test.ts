import { EnvValidationError } from '@pintell/server-kit';
import { describe, expect, it } from 'vitest';

import { silentLog } from '../../common/logging/log-sink.js';
import { streamWhile } from './event-channel.js';
import { loadModelConfig } from './model-config.js';
import { failureCode } from './model-failure.js';
import { ModelRuntime } from './model-runtime.js';
import { abortedUsage, QuotaHold, tokensForChars } from './quota-hold.js';
import { QuotaLedger, RecordingLog } from './testing/claude-fakes.js';

const reservation = { organizationId: 'org_1', period: '2026-09', reserved: 10_000 };

describe('QuotaHold', () => {
  it('settles exactly once, whatever path calls it afterwards', async () => {
    const ledger = new QuotaLedger();
    const hold = new QuotaHold(ledger, reservation, silentLog);
    await hold.settle({ inputTokens: 120, outputTokens: 30 });
    await hold.release();
    await hold.settle({ inputTokens: 1, outputTokens: 1 });
    expect(ledger.settled).toEqual([{ inputTokens: 120, outputTokens: 30 }]);
    expect(ledger.released).toBe(0);
    expect(hold.isOpen).toBe(false);
  });

  it('releases once and logs, never throws, when the store fails', async () => {
    const log = new RecordingLog();
    const failing = {
      settle: () => Promise.reject(new Error('db down')),
      release: () => Promise.reject(new Error('db down')),
    };
    const hold = new QuotaHold(failing, reservation, log);
    await expect(hold.release()).resolves.toBeUndefined();
    await hold.release();
    expect(log.lines.filter((line) => line.level === 'error')).toHaveLength(1);
  });

  it('charges an aborted stream for the estimated prompt and the text already sent', () => {
    expect(abortedUsage(500, 30)).toEqual({ inputTokens: 500, outputTokens: 10 });
    expect(tokensForChars(0)).toBe(1);
    expect(tokensForChars(301)).toBe(101);
  });
});

describe('streamWhile', () => {
  it('yields what the work emits, in order, then returns its result', async () => {
    const stream = streamWhile<number, string>(async (emit) => {
      emit(1);
      await Promise.resolve();
      emit(2);
      emit(3);
      return 'done';
    });
    const seen: number[] = [];
    let next = await stream.next();
    while (next.done !== true) {
      seen.push(next.value);
      next = await stream.next();
    }
    expect(seen).toEqual([1, 2, 3]);
    expect(next.value).toBe('done');
  });

  it('surfaces a rejection after the events emitted before it', async () => {
    const stream = streamWhile<number, string>((emit) => {
      emit(7);
      return Promise.reject(new Error('boom'));
    });
    expect(await stream.next()).toEqual({ value: 7, done: false });
    await expect(stream.next()).rejects.toThrow('boom');
  });
});

describe('model configuration', () => {
  it('defaults to the capable tier only, with the focus group for records', () => {
    const config = loadModelConfig({});
    expect(config.chat.deep).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
    expect(config.chat.fast).toBeNull();
    expect(config.torLetter.effort).toBe('low');
    expect(config.chatCountryGroup).toBe('cis_plus');
    expect(config.anthropicApiKey).toBeUndefined();
  });

  it('enables the fast tier and every-country records on request', () => {
    const config = loadModelConfig({
      CHAT_FAST_MODEL: 'claude-sonnet-5',
      CHAT_COUNTRY_GROUP: 'all',
      CHAT_EFFORT: 'high',
    });
    expect(config.chat.fast).toEqual({ model: 'claude-sonnet-5', effort: 'low' });
    expect(config.chat.deep.effort).toBe('high');
    expect(config.chatCountryGroup).toBeNull();
  });

  it('refuses an unknown effort or country group at boot', () => {
    expect(() => loadModelConfig({ CHAT_EFFORT: 'extreme' })).toThrow(EnvValidationError);
    expect(() => loadModelConfig({ CHAT_COUNTRY_GROUP: 'atlantis' })).toThrow(EnvValidationError);
  });

  it('reads a dotted Claude version as the API id, and refuses what is not a Claude id', () => {
    const config = loadModelConfig({
      CHAT_MODEL: 'claude-opus-5.5',
      TOR_LETTER_MODEL: 'Claude-Sonnet-5.5',
    });
    expect(config.chat.deep.model).toBe('claude-opus-5-5');
    expect(config.torLetter.model).toBe('claude-sonnet-5-5');
    expect(() => loadModelConfig({ CHAT_MODEL: 'gpt-5' })).toThrow(EnvValidationError);
    expect(() => loadModelConfig({ CHAT_FAST_MODEL: 'anthropic.claude-opus-5-5' })).toThrow(
      /CHAT_FAST_MODEL/,
    );
  });

  it('keeps reranking off unless a backend is chosen, and builds Cohere when it is', () => {
    const off = loadModelConfig({});
    expect(off.rerank).toMatchObject({ backend: 'none', topN: 5, timeoutMs: 5_000 });
    expect(ModelRuntime.fromConfig(off).reranker).toBeNull();
    const cohere = loadModelConfig({
      RERANK_BACKEND: 'cohere',
      COHERE_API_KEY: 'co-0123456789abcdefghij',
      RERANK_MODEL: 'rerank-multilingual-v3.0',
      RERANK_TOP_N: '3',
    });
    expect(cohere.rerank.topN).toBe(3);
    expect(ModelRuntime.fromConfig(cohere).reranker?.name).toBe('cohere:rerank-multilingual-v3.0');
  });

  it('refuses a rerank backend without its key, or an unknown one, at boot', () => {
    expect(() => loadModelConfig({ RERANK_BACKEND: 'cohere' })).toThrow(EnvValidationError);
    expect(() => loadModelConfig({ RERANK_BACKEND: 'local' })).toThrow(EnvValidationError);
  });

  it('maps transient model failures to a retryable stream error', () => {
    expect(failureCode('overloaded')).toBe('service_unavailable');
    expect(failureCode('authentication')).toBe('feature_disabled');
    expect(failureCode('refused')).toBe('internal_error');
  });
});
