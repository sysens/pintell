import { describe, expect, it } from 'vitest';

import { ScriptedClaude } from '../__fixtures__/claude.js';
import { YEARS_QUOTE } from './__fixtures__/texts.js';
import {
  EXTRACTION_DEFAULTS,
  extractionMaxTokens,
  LONG_DOCUMENT,
  RequirementExtractor,
} from './requirement-extractor.js';

const LONG = `${YEARS_QUOTE} `.repeat(Math.ceil(LONG_DOCUMENT.chars / YEARS_QUOTE.length));

function requestOver(sourceText: string) {
  return new RequirementExtractor(new ScriptedClaude([])).buildRequest({
    sourceText,
    kind: 'document',
    roleSlugs: ['team-leader'],
    answer: 'positions',
  });
}

describe('the answer of a long document read whole', () => {
  it('is given more room than a short source', () => {
    expect(LONG.length).toBeGreaterThan(LONG_DOCUMENT.chars);
    expect(requestOver(YEARS_QUOTE).max_tokens).toBe(EXTRACTION_DEFAULTS.maxTokens);
    expect(requestOver(LONG).max_tokens).toBe(LONG_DOCUMENT.maxTokens);
  });

  it('is budgeted by the function the worker reserves with', () => {
    expect(extractionMaxTokens(LONG_DOCUMENT.chars)).toBe(EXTRACTION_DEFAULTS.maxTokens);
    expect(extractionMaxTokens(LONG_DOCUMENT.chars + 1)).toBe(LONG_DOCUMENT.maxTokens);
    // A deployment that already allows more keeps its own budget.
    expect(extractionMaxTokens(LONG.length, 48_000)).toBe(48_000);
  });
});
