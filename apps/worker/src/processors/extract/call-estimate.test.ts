import { TRANSCRIPTION_LIMITS, transcriptionMaxTokens } from '@pintell/ai/transcription';
import { describe, expect, it } from 'vitest';

import { transcriptionCall, transcriptionTokens, worstCaseUsd } from './call-estimate.js';

describe('transcription estimates', () => {
  it('holds every page as an image and the whole output budget of the request', () => {
    const call = transcriptionCall(10);
    expect(call).toEqual({
      inputTokens: TRANSCRIPTION_LIMITS.promptTokens + 10 * TRANSCRIPTION_LIMITS.inputTokensPerPage,
      maxOutputTokens: transcriptionMaxTokens(10),
    });
    // A page image is at most 1,568 tokens: the estimate must never be below it.
    expect(call.inputTokens).toBeGreaterThan(10 * 1568);
  });

  it('reserves one request per batch of pages', () => {
    const tokens = transcriptionTokens([10, 10, 6]);
    const single = (pages: number) => {
      const call = transcriptionCall(pages);
      return call.inputTokens + call.maxOutputTokens;
    };
    expect(tokens).toBe(2 * single(10) + single(6));
    expect(transcriptionTokens([])).toBe(0);
  });

  it('covers what a measured dense page cost, with room to spare', () => {
    // Measured on Opus 5: 1,647 input and 1,252 output tokens a page, $0.040.
    const nine = transcriptionCall(9);
    expect(nine.inputTokens).toBeGreaterThan(9 * 1647);
    expect(nine.maxOutputTokens).toBeGreaterThan(2 * 9 * 1252);
    expect(worstCaseUsd('claude-opus-5', [nine])).toBeGreaterThan(9 * 0.04);
  });
});
