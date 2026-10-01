import { CANONICAL_REQUIREMENT_KEYS } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { resolve } from '../__fixtures__/json-schema.js';
import { ScriptedClaude } from '../__fixtures__/claude.js';
import type { StructuredSchema } from '../core/structured-schema.js';
import { answer, requirementRow } from './__fixtures__/answers.js';
import { TURNOVER_QUOTE, YEARS_QUOTE } from './__fixtures__/texts.js';
import { DEFAULT_KEY_CATALOGUE, keyCatalogue } from './key-catalogue.js';
import { namespaceKey } from './normalise.js';
import { extractionOutputFormat } from './output-schema.js';
import { KEY_GLOSSARY } from './prompt/grammar.js';
import { EXTRACTION_SYSTEM_PROMPT, extractionSystemPrompt } from './prompt/system-prompt.js';
import { RequirementExtractor } from './requirement-extractor.js';

/** The active vocabulary with `equipment` deactivated and one key an operator added. */
const ACTIVE = keyCatalogue([
  ...CANONICAL_REQUIREMENT_KEYS.filter((key) => key !== 'equipment').map((key) => ({
    key,
    labelEn: key,
    description: 'an operator description that the glossary replaces',
  })),
  {
    key: 'site_visit_certificate',
    labelEn: 'Site visit certificate',
    description: 'A certificate that the bidder\n  visited the site.',
  },
  { key: 'other:museum_experience', labelEn: 'Museum experience', description: null },
]);

function offeredKeys(schema: StructuredSchema): readonly (string | number | boolean | null)[] {
  const requirements = schema.properties?.requirements?.items;
  const item = requirements?.$ref === undefined ? requirements : resolve(schema, requirements.$ref);
  const key = item?.properties?.key;
  const variants = (key?.anyOf ?? []).map((variant) =>
    variant.$ref === undefined ? variant : resolve(schema, variant.$ref),
  );
  return variants.flatMap((variant) => variant.enum ?? []);
}

describe('keyCatalogue', () => {
  it('seeds the fallback from the canonical list and its glossary', () => {
    expect(DEFAULT_KEY_CATALOGUE.map((entry) => entry.key)).toEqual([
      ...CANONICAL_REQUIREMENT_KEYS,
    ]);
    expect(DEFAULT_KEY_CATALOGUE[0]?.meaning).toBe(KEY_GLOSSARY.annual_turnover_avg);
  });

  it('offers active canonical keys first, then operators’ keys, never other: keys', () => {
    const keys = ACTIVE.map((entry) => entry.key);
    expect(keys).not.toContain('equipment');
    expect(keys).not.toContain('other:museum_experience');
    expect(keys.at(-1)).toBe('site_visit_certificate');
    expect(keys.indexOf('annual_turnover_avg')).toBe(0);
    expect(ACTIVE[0]?.meaning).toBe(KEY_GLOSSARY.annual_turnover_avg);
  });

  it('describes an operator’s key on one bounded line', () => {
    expect(ACTIVE.at(-1)?.meaning).toBe('A certificate that the bidder visited the site.');
    const long = keyCatalogue([{ key: 'long_key', labelEn: 'x'.repeat(900), description: null }]);
    expect(long[0]?.meaning).toHaveLength(300);
  });
});

describe('the catalogue in the request', () => {
  it('teaches the active keys only, and keeps the seeded prompt as the default', () => {
    const prompt = extractionSystemPrompt(ACTIVE);
    expect(prompt).toContain('  site_visit_certificate - A certificate that the bidder');
    expect(prompt).not.toContain('  equipment - ');
    expect(extractionSystemPrompt(ACTIVE)).toBe(prompt);
    expect(extractionSystemPrompt()).toBe(EXTRACTION_SYSTEM_PROMPT);
    expect(EXTRACTION_SYSTEM_PROMPT).toContain('  equipment - ');
  });

  it('offers exactly the catalogue in the output schema key enum', () => {
    const schema = extractionOutputFormat({
      roleSlugs: [],
      withScopeSummary: false,
      keys: ACTIVE.map((entry) => entry.key),
    });
    expect(offeredKeys(schema)).toContain('site_visit_certificate');
    expect(offeredKeys(schema)).not.toContain('equipment');
    const none = extractionOutputFormat({ roleSlugs: [], withScopeSummary: false, keys: [] });
    expect(offeredKeys(none)).toEqual([]);
  });

  it('keeps offered keys and sends a deactivated one to review as other:', () => {
    const offered = new Set(ACTIVE.map((entry) => entry.key));
    expect(namespaceKey('site_visit_certificate', offered)).toBe('site_visit_certificate');
    expect(namespaceKey('equipment', offered)).toBe('other:equipment');
    expect(namespaceKey('equipment')).toBe('equipment');
  });

  it('extracts under the catalogue end to end', async () => {
    const client = new ScriptedClaude([
      answer({
        requirements: [
          requirementRow('site_visit_certificate', YEARS_QUOTE),
          requirementRow('equipment', TURNOVER_QUOTE),
        ],
      }),
    ]);
    const extractor = new RequirementExtractor(client, {}, { now: () => 0 });
    const result = await extractor.extract({
      sourceText: `${YEARS_QUOTE} ${TURNOVER_QUOTE}`,
      kind: 'document',
      roleSlugs: [],
      keys: ACTIVE,
    });
    expect(result.ok && result.value.requirements.map((row) => row.key)).toEqual([
      'site_visit_certificate',
      'other:equipment',
    ]);
    const system = client.request(0).system;
    expect(Array.isArray(system) && system[0]?.text).toBe(extractionSystemPrompt(ACTIVE));
  });
});
