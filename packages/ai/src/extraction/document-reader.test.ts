import { RateLimitError } from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import { refusal, ScriptedClaude } from '../__fixtures__/claude.js';
import { answer, requirementRow, SUMMARY } from './__fixtures__/answers.js';
import { BACKGROUND, QUALIFICATION_SECTION, REAL_QUOTE } from './__fixtures__/texts.js';
import { readDocument } from './document-reader.js';
import { planDocument } from './documents.js';
import type { ExtractionAnswer } from './output-schema.js';
import { RequirementExtractor } from './requirement-extractor.js';

const ROLES = ['team-leader'];
const CHUNKED = { wholeDocumentChars: 0, chunkChars: 700 };
const LONG = `${QUALIFICATION_SECTION} `.repeat(6);

async function read(
  client: ScriptedClaude,
  text: string,
  options = {},
  excludeKeys: string[] = [],
  answer: ExtractionAnswer = 'requirements',
) {
  // One request per chunk, a single part asked for: these are about chunks.
  // Reading the whole answer in its three parts is in source-reading.test.ts.
  const extractor = new RequirementExtractor(client, {}, { now: () => 0 });
  return readDocument(extractor, {
    plan: planDocument(text, options),
    roleSlugs: ROLES,
    excludeKeys,
    answer,
  });
}

describe('reading a whole document', () => {
  it('makes one request for a part, asks for the summary and reads it back', async () => {
    const client = new ScriptedClaude([answer({ scopeSummary: SUMMARY })]);
    const reading = await read(
      client,
      `${BACKGROUND} ${QUALIFICATION_SECTION}`,
      {},
      [],
      'selection',
    );
    expect(client.calls).toBe(1);
    expect(client.userText(0)).toContain('complete text of a tender document');
    expect(reading.output.scopeSummary).toEqual(SUMMARY);
    expect(reading.failure).toBeNull();
  });

  it('leaves the summary out when the caller keeps none', async () => {
    // The one part that carries the summary, read on its own.
    const client = new ScriptedClaude([answer()]);
    const extractor = new RequirementExtractor(client, {}, { now: () => 0 });
    await readDocument(extractor, {
      plan: planDocument(`${BACKGROUND} ${QUALIFICATION_SECTION}`),
      roleSlugs: ROLES,
      answer: 'selection',
      withScopeSummary: false,
    });
    expect(client.calls).toBe(1);
    const schema = client.request(0).output_config?.format?.schema;
    expect(Object.keys(schema?.properties ?? {})).toContain('evaluationCriteria');
    expect(Object.keys(schema?.properties ?? {})).not.toContain('scopeSummary');
    expect(client.userText(0)).toContain('This call does not ask for a scope summary.');
  });

  it('spends nothing when the plan selected nothing', async () => {
    const client = new ScriptedClaude([]);
    const reading = await read(client, BACKGROUND.repeat(3));
    expect(client.calls).toBe(0);
    expect(reading.output.requirements).toEqual([]);
    expect(reading.costUsd).toBe(0);
    expect(reading.failure).toBeNull();
  });
});

describe('reading chunks', () => {
  it('yields one requirement for the same criterion found in several chunks', async () => {
    const same = () =>
      answer({ requirements: [requirementRow('general_experience_years', REAL_QUOTE)] });
    const client = new ScriptedClaude([same(), same(), same(), same(), same(), same()]);
    const reading = await read(client, LONG, CHUNKED);
    expect(client.calls).toBeGreaterThan(1);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.duplicatesDropped).toBe(client.calls - 1);
  });

  it('keeps the same key with a different quote — two statements are two facts', async () => {
    const other = REAL_QUOTE.replace('five (5)', 'ten (10)');
    const client = new ScriptedClaude([
      answer({
        requirements: [
          requirementRow('general_experience_years', REAL_QUOTE),
          requirementRow('general_experience_years', other),
        ],
      }),
    ]);
    const reading = await read(client, `${BACKGROUND} ${QUALIFICATION_SECTION}`);
    expect(reading.output.requirements).toHaveLength(2);
    expect(reading.output.duplicatesDropped).toBe(0);
  });

  it('frames each chunk as a part and asks it for no summary', async () => {
    const client = new ScriptedClaude(Array.from({ length: 6 }, () => answer()));
    await read(client, LONG, CHUNKED, [], 'selection');
    expect(client.userText(0)).toMatch(/This is part \d+ of \d+\./);
    expect(client.userText(0)).toContain('This call does not ask for a scope summary.');
  });

  it('drops a key a cheaper layer already read, and names it in the request', async () => {
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('bid_security', REAL_QUOTE)] }),
    ]);
    const reading = await read(client, `${BACKGROUND} ${QUALIFICATION_SECTION}`, {}, [
      'bid_security',
    ]);
    expect(reading.output.requirements).toEqual([]);
    expect(reading.output.excludedKeysReturned).toBe(1);
    expect(client.userText(0)).toContain('bid_security');
  });
});

describe('degradation', () => {
  it('keeps earlier chunks when a later one fails, and stops there', async () => {
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('general_experience_years', REAL_QUOTE)] }),
      new RateLimitError(429, undefined, 'rate limited', new Headers()),
      answer({ requirements: [requirementRow('other:never_reached', REAL_QUOTE)] }),
    ]);
    const reading = await read(client, LONG, { ...CHUNKED, maxChunks: 6 });
    expect(client.calls).toBe(2);
    expect(reading.output.requirements.map((row) => row.key)).toEqual(['general_experience_years']);
    expect(reading.failure?.reason).toBe('rate_limited');
    expect(reading.chunksAborted).toBeGreaterThanOrEqual(1);
  });

  it('records a refusal with what was already extracted', async () => {
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('general_experience_years', REAL_QUOTE)] }),
      refusal(),
    ]);
    const reading = await read(client, LONG, CHUNKED);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.failure?.reason).toBe('refused');
  });

  it('lets the least confident chunk decide whether the run needs review', async () => {
    const client = new ScriptedClaude([
      answer({ extractionConfidence: 0.95 }),
      answer({ extractionConfidence: 0.5 }),
      answer({ extractionConfidence: 0.9 }),
    ]);
    const reading = await read(client, LONG, { ...CHUNKED, maxChunks: 3 });
    expect(reading.output.extractionConfidence).toBe(0.5);
    expect(reading.output.needsReview).toBe(true);
  });
});

describe('accounting', () => {
  it('adds tokens and cost up across chunks', async () => {
    const client = new ScriptedClaude([
      answer({}, { input: 1000, output: 200, cacheRead: 0 }),
      answer({}, { input: 1500, output: 300, cacheRead: 0 }),
      answer({}, { input: 500, output: 100, cacheRead: 0 }),
    ]);
    const reading = await read(client, LONG, { ...CHUNKED, maxChunks: 3 });
    expect(client.calls).toBe(3);
    expect(reading.chunksRead).toBe(3);
    expect(reading.usage.inputTokens).toBe(3000);
    expect(reading.usage.outputTokens).toBe(600);
    expect(reading.calls.map((call) => call.model)).toEqual(Array(3).fill('claude-haiku-4-5'));
    expect(reading.costUsd).toBeCloseTo(0.006, 9);
  });
});
