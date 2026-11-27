import {
  DOCUMENT_DEFAULTS,
  EXTRACTION_DEFAULTS,
  LONG_DOCUMENT,
  planDocument,
} from '@pintell/ai/extraction';
import { describe, expect, it } from 'vitest';

import { extractionCall, extractionCallTokens, planCalls, sourceCalls } from './call-estimate.js';
import { uploadReservationTokens } from './upload-quota.js';

const REQUIREMENT =
  'The Consultant shall have a university degree in civil engineering and at least 10 years of experience in road supervision. ';
const BACKGROUND =
  'The road crosses three districts and was last rehabilitated a decade ago; traffic has grown since. ';

describe('uploadReservationTokens', () => {
  it('holds one request for a document sent whole and read by one', () => {
    const text = REQUIREMENT.repeat(40);
    expect(planDocument(text).wholeDocument).toBe(true);
    expect(uploadReservationTokens(text, 1)).toBe(extractionCallTokens(text.length));
  });

  it('holds every request a reading in parts sends, each over the whole text', () => {
    // The full answer on Anthropic's API: three requests, three prompts, three output budgets.
    const text = REQUIREMENT.repeat(40);
    expect(uploadReservationTokens(text, 3)).toBe(3 * extractionCallTokens(text.length));
    expect(planCalls(planDocument(text), 3)).toEqual(sourceCalls(text.length, 3));
    expect(sourceCalls(text.length, 3)).toEqual(Array(3).fill(extractionCall(text.length)));
  });

  it('holds the longer answer of a long document sent whole, in one request', () => {
    // A 150-page Request for Proposals: past the long-document mark, within the whole-document limit.
    const text = BACKGROUND.repeat(1500) + REQUIREMENT.repeat(30) + BACKGROUND.repeat(1500);
    expect(text.length).toBeGreaterThan(LONG_DOCUMENT.chars);
    expect(planDocument(text).wholeDocument).toBe(true);
    expect(uploadReservationTokens(text, 1)).toBe(extractionCallTokens(text.length));
    expect(extractionCall(text.length).maxOutputTokens).toBe(LONG_DOCUMENT.maxTokens);
    expect(extractionCall(REQUIREMENT.length).maxOutputTokens).toBe(EXTRACTION_DEFAULTS.maxTokens);
  });

  it('holds one request per chunk the plan reads, not the most a document could have', () => {
    // Longer than any text the harvester stores, so chunked, with its requirements in one place.
    const text = BACKGROUND.repeat(2200) + REQUIREMENT.repeat(30) + BACKGROUND.repeat(2200);
    const plan = planDocument(text);
    expect(plan.wholeDocument).toBe(false);
    expect(plan.selected.length).toBeGreaterThan(0);
    const most =
      DOCUMENT_DEFAULTS.maxChunks +
      DOCUMENT_DEFAULTS.maxPointsChunks +
      DOCUMENT_DEFAULTS.maxStaffingChunks;
    expect(plan.selected.length).toBeLessThan(most);
    const perRequest = plan.selected.reduce(
      (sum, chunk) => sum + extractionCallTokens(chunk.text.length),
      0,
    );
    expect(uploadReservationTokens(text, 1)).toBe(perRequest);
    expect(uploadReservationTokens(text, 1)).toBeLessThan(
      most * extractionCallTokens(DOCUMENT_DEFAULTS.chunkChars),
    );
    // Every chunk is read by every request of the answer.
    expect(uploadReservationTokens(text, 3)).toBe(3 * perRequest);
  });

  it('still holds the smallest request for a document nothing is read from', () => {
    const text = BACKGROUND.repeat(40);
    expect(planDocument(text).selected).toEqual([]);
    expect(uploadReservationTokens(text, 1)).toBe(extractionCallTokens(0));
    expect(uploadReservationTokens(text, 3)).toBe(extractionCallTokens(0));
  });
});
