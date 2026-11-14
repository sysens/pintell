import { DOCUMENT_DEFAULTS, planDocument } from '@pintell/ai/extraction';
import { describe, expect, it } from 'vitest';

import { extractionCallTokens } from './call-estimate.js';
import { uploadReservationTokens } from './upload-quota.js';

const REQUIREMENT =
  'The Consultant shall have a university degree in civil engineering and at least 10 years of experience in road supervision. ';
const BACKGROUND =
  'The road crosses three districts and was last rehabilitated a decade ago; traffic has grown since. ';

describe('uploadReservationTokens', () => {
  it('holds one request for a document sent whole', () => {
    const text = REQUIREMENT.repeat(40);
    expect(planDocument(text).wholeDocument).toBe(true);
    expect(uploadReservationTokens(text)).toBe(extractionCallTokens(text.length));
  });

  it('holds one request per chunk the plan reads, not the most a document could have', () => {
    // Long enough to be chunked, with its requirements in one place.
    const text = BACKGROUND.repeat(1800) + REQUIREMENT.repeat(30) + BACKGROUND.repeat(1800);
    const plan = planDocument(text);
    expect(plan.wholeDocument).toBe(false);
    expect(plan.selected.length).toBeGreaterThan(0);
    const most =
      DOCUMENT_DEFAULTS.maxChunks +
      DOCUMENT_DEFAULTS.maxPointsChunks +
      DOCUMENT_DEFAULTS.maxStaffingChunks;
    expect(plan.selected.length).toBeLessThan(most);
    expect(uploadReservationTokens(text)).toBe(
      plan.selected.reduce((sum, chunk) => sum + extractionCallTokens(chunk.text.length), 0),
    );
    expect(uploadReservationTokens(text)).toBeLessThan(
      most * extractionCallTokens(DOCUMENT_DEFAULTS.chunkChars),
    );
  });

  it('still holds the smallest request for a document nothing is read from', () => {
    const text = BACKGROUND.repeat(40);
    expect(planDocument(text).selected).toEqual([]);
    expect(uploadReservationTokens(text)).toBe(extractionCallTokens(0));
  });
});
