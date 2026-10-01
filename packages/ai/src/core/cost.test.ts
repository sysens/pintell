import { describe, expect, it } from 'vitest';

import { message } from '../__fixtures__/claude.js';
import {
  costOfLines,
  estimateCost,
  MODEL_PRICES,
  priceFor,
  usageLines,
  ZERO_USAGE,
} from './cost.js';
import { matchModelKey, supportsEffort, supportsRefusalFallback } from './models.js';

const MILLION_IN = { ...ZERO_USAGE, inputTokens: 1_000_000 };

describe('estimateCost', () => {
  it('prices every model the task table names', () => {
    for (const model of [
      'claude-opus-5',
      'claude-opus-5-5',
      'claude-sonnet-5',
      'claude-haiku-4-5',
      'claude-fable-5-1',
    ]) {
      expect(priceFor(model), model).not.toBeNull();
    }
    expect(estimateCost('claude-opus-5', MILLION_IN)).toBe(5);
    expect(estimateCost('claude-opus-5', { ...ZERO_USAGE, outputTokens: 1_000_000 })).toBe(25);
  });

  it('bills cache reads at a tenth and cache writes at 1.25x the input rate', () => {
    const read = estimateCost('claude-haiku-4-5', {
      ...ZERO_USAGE,
      cacheReadInputTokens: 1_000_000,
    });
    const write = estimateCost('claude-haiku-4-5', {
      ...ZERO_USAGE,
      cacheCreationInputTokens: 1_000_000,
    });
    expect(read * 10).toBeCloseTo(estimateCost('claude-haiku-4-5', MILLION_IN), 9);
    expect(write).toBeCloseTo(1.25, 9);
  });

  it('uses the published cache-read rate where a model has its own', () => {
    expect(MODEL_PRICES['claude-fable-5-1']?.cacheRead).toBe(0.25);
    expect(MODEL_PRICES['claude-opus-5-5']?.cacheRead).toBe(0.2);
  });

  it('prices an unknown model at zero rather than guessing', () => {
    expect(estimateCost('some-model-we-do-not-price', MILLION_IN)).toBe(0);
    expect(estimateCost('gpt-nonexistent', MILLION_IN)).toBe(0);
  });

  it('prices a dated snapshot as its family — the legacy $0 bug', () => {
    const dated = estimateCost('claude-haiku-4-5-20251001', MILLION_IN);
    expect(dated).toBe(estimateCost('claude-haiku-4-5', MILLION_IN));
    expect(dated).toBeGreaterThan(0);
  });

  it('never lets a shorter key capture a different model', () => {
    expect(estimateCost('claude-haiku', MILLION_IN)).toBe(0);
    expect(estimateCost('claude-opus-5-5', MILLION_IN)).toBe(4);
    expect(matchModelKey('claude-opus-5-7', ['claude-opus-5'])).toBeNull();
    expect(matchModelKey('claude-opus-5-5-20270101', ['claude-opus-5', 'claude-opus-5-5'])).toBe(
      'claude-opus-5-5',
    );
  });

  it('rounds to the micro-dollar', () => {
    expect(
      estimateCost('claude-opus-5', { ...ZERO_USAGE, inputTokens: 1400, outputTokens: 260 }),
    ).toBe(0.0135);
  });
});

describe('usageLines', () => {
  it('reads top-level usage when no fallback ran', () => {
    const lines = usageLines(message('{}', { input: 1400, output: 260, cacheRead: 1100 }));
    expect(lines).toEqual([
      {
        model: 'claude-opus-5',
        usage: {
          inputTokens: 1400,
          outputTokens: 260,
          cacheReadInputTokens: 1100,
          cacheCreationInputTokens: 0,
        },
      },
    ]);
  });

  it('bills a fallback at the fallback model and skips a decline before any output', () => {
    const served = message('{}', {
      model: 'claude-opus-4-8',
      input: 900,
      output: 300,
      iterations: [
        {
          type: 'message',
          model: 'claude-opus-5',
          input_tokens: 900,
          output_tokens: 0,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
          cache_creation: null,
        },
        {
          type: 'fallback_message',
          model: 'claude-opus-4-8',
          input_tokens: 900,
          output_tokens: 300,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
          cache_creation: null,
        },
      ],
    });
    const lines = usageLines(served);
    expect(lines.map((line) => line.model)).toEqual(['claude-opus-4-8']);
    const { usage, costUsd } = costOfLines(lines);
    expect(usage.outputTokens).toBe(300);
    expect(costUsd).toBe(0.012);
  });
});

describe('model capabilities', () => {
  it('sends effort only where it is accepted, snapshots included', () => {
    expect(supportsEffort('claude-opus-5')).toBe(true);
    expect(supportsEffort('claude-sonnet-5')).toBe(true);
    expect(supportsEffort('claude-haiku-4-5')).toBe(false);
    expect(supportsEffort('claude-haiku-4-5-20251001')).toBe(false);
    expect(supportsEffort('some-model-we-have-not-seen')).toBe(false);
  });

  it('opts into refusal fallbacks only on models with classifiers', () => {
    expect(supportsRefusalFallback('claude-opus-5')).toBe(true);
    expect(supportsRefusalFallback('claude-haiku-4-5')).toBe(false);
  });
});
