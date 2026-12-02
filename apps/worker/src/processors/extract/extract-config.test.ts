import { priceFor } from '@pintell/ai';
import { EnvValidationError } from '@pintell/server-kit';
import { describe, expect, it } from 'vitest';

import { ScriptedClaude } from './__fixtures__/claude.js';
import { createExtractor, extractionModel, extractionModelSettings } from './extract-config.js';

describe('createExtractor', () => {
  it('reads in parts, since the API refuses the schema of the whole answer', () => {
    const extractor = createExtractor(new ScriptedClaude(), {});
    expect(extractor?.requests()).toEqual(['requirements', 'positions', 'selection']);
    // An expert search asks for one part, and that is one request.
    expect(extractor?.requests('positions')).toEqual(['positions']);
  });

  it('is none without a model', () => {
    expect(createExtractor(null, {})).toBeNull();
  });
});

describe('extractionModelSettings', () => {
  it('takes a model with a published price, snapshot ids included', () => {
    expect(extractionModelSettings({ EXTRACTION_MODEL: 'claude-opus-5-5' })).toEqual({
      model: 'claude-opus-5-5',
    });
    expect(extractionModelSettings({ EXTRACTION_MODEL: 'claude-haiku-4-5-20251001' })).toEqual({
      model: 'claude-haiku-4-5-20251001',
    });
  });

  it('reads a dotted version as the API id, and refuses what is not a Claude id', () => {
    expect(extractionModelSettings({ EXTRACTION_MODEL: 'claude-sonnet-5.5' })).toEqual({
      model: 'claude-sonnet-5-5',
    });
    expect(() => extractionModelSettings({ EXTRACTION_MODEL: 'sonnet-5-5' })).toThrow(
      /EXTRACTION_MODEL: must be an Anthropic model id/,
    );
  });

  it('stops the boot for a model without a price, whose runs would count as free', () => {
    const boot = () => extractionModelSettings({ EXTRACTION_MODEL: 'claude-haiku-5-5' });
    expect(boot).toThrow(EnvValidationError);
    expect(boot).toThrow(/EXTRACTION_MODEL: has no published price/);
  });

  it('falls back to a priced package default', () => {
    const settings = extractionModelSettings({});
    expect(settings).toEqual({});
    expect(priceFor(extractionModel(settings))).not.toBeNull();
  });
});
