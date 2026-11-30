import { DEFAULT_KEY_CATALOGUE, RequirementExtractor } from '@pintell/ai/extraction';
import { canonical } from '@pintell/domain/text';
import { describe, expect, it } from 'vitest';

import {
  answer,
  askedOf,
  emptyReply,
  EXPERIENCE_QUOTE,
  NOTICE_BODY,
  PARTS,
  requirementRow,
  ScriptedClaude,
  SUMMARY,
  userText,
} from './__fixtures__/claude.js';
import { createExtractor } from './extract-config.js';
import { referenceYearOf, runPipeline } from './pipeline.js';

const TOR_TEXT =
  'Terms of Reference. The Consultant shall have a minimum of 5 years of experience in ' +
  'road supervision. The firm shall have completed at least 2 similar contracts in the last ' +
  'five years. Qualification requirements: the firm must be legally registered. ' +
  'The key expert shall hold a degree in civil engineering. '.repeat(3);

const DOCUMENT = {
  id: 'doc-tor',
  kind: 'tor' as const,
  url: 'https://example.test/tor',
  text: TOR_TEXT,
};

function extractorFor(claude: ScriptedClaude): RequirementExtractor {
  return new RequirementExtractor(claude, {}, { now: () => 0 });
}

const base = {
  noticeBody: canonical(NOTICE_BODY),
  documents: [],
  referenceYear: 2026,
  seedKeys: [],
  roleSlugs: ['team_leader'],
  keys: DEFAULT_KEY_CATALOGUE,
};

describe('runPipeline', () => {
  it('runs L1 alone without a model and records no spend', async () => {
    const result = await runPipeline({ ...base, layers: ['L1'], extractor: null });
    expect(result.outcome.requirements.map((item) => item.draft.key).sort()).toEqual([
      'annual_turnover_avg',
      'bid_security',
    ]);
    expect(result.readings).toEqual([]);
    expect(result.outcome.models).toEqual([]);
  });

  it('asks L2 only for what L1 did not establish and keeps its summary and confidence', async () => {
    const claude = new ScriptedClaude(
      answer({
        requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)],
        scopeSummary: SUMMARY,
        extractionConfidence: 0.65,
      }),
    );
    const result = await runPipeline({
      ...base,
      layers: ['L1', 'L2'],
      extractor: extractorFor(claude),
    });
    expect(claude.readings).toBe(1);
    expect(claude.requests).toHaveLength(PARTS);
    expect(userText(claude.requests[0])).toContain('annual_turnover_avg');
    const l2 = result.outcome.requirements.filter((item) => item.layer === 'L2');
    expect(l2.map((item) => [item.draft.key, item.grounding])).toEqual([
      ['general_experience_years', 'verified'],
    ]);
    expect(result.readings).toEqual([
      expect.objectContaining({ layer: 'L2', summary: SUMMARY, confidence: 0.65 }),
    ]);
    const report = result.outcome.layers.find((layer) => layer.layer === 'L2');
    expect(report?.usage.model).toBe('claude-opus-5');
    expect(report?.usage.costMicroUsd).toBeGreaterThan(0);
    // Each of the three requests read its own cached prompt.
    expect(result.readings[0]?.cacheReadTokens).toBe(PARTS * 400);
    expect(report?.usage.inputTokens).toBe(PARTS * 1000);
  });

  it('asks for the summary once, and not at all where the pass keeps none', async () => {
    const asked = async (withSummary: boolean | undefined) => {
      const claude = new ScriptedClaude(
        answer({ requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)] }),
      );
      await runPipeline({
        ...base,
        layers: ['L1', 'L2'],
        extractor: extractorFor(claude),
        withSummary,
      });
      expect(claude.requests).toHaveLength(PARTS);
      return claude.requests.flatMap(askedOf).filter((list) => list === 'scopeSummary').length;
    };
    expect(await asked(undefined)).toBe(1);
    expect(await asked(true)).toBe(1);
    expect(await asked(false)).toBe(0);
  });

  it('spends nothing on a body with no requirement language', async () => {
    const claude = new ScriptedClaude();
    const result = await runPipeline({
      ...base,
      noticeBody: 'Expressions of interest are invited from consulting firms.',
      layers: ['L1', 'L2'],
      extractor: extractorFor(claude),
    });
    expect(claude.requests).toEqual([]);
    const report = result.outcome.layers.find((layer) => layer.layer === 'L2');
    expect(report?.notes).toMatchObject({ skipped_no_requirement_language: 1 });
    expect(result.outcome.status).toBe('ok');
  });

  it('keeps what L1 found when the model fails', async () => {
    const claude = new ScriptedClaude(emptyReply());
    const result = await runPipeline({
      ...base,
      layers: ['L1', 'L2'],
      extractor: extractorFor(claude),
    });
    expect(result.outcome.status).toBe('degraded');
    expect(result.outcome.requirements).toHaveLength(2);
    expect(result.outcome.error).toMatch(/^L2: /);
    expect(result.readings).toEqual([expect.objectContaining({ layer: 'L2', confidence: null })]);
    const report = result.outcome.layers.find((layer) => layer.layer === 'L2');
    expect(report?.usage.costMicroUsd).toBeGreaterThan(0);
  });

  it('keeps what the other requests of a source read when one of them fails', async () => {
    // The positions request comes back empty; the criteria and the summary were read and paid for.
    const read = answer({
      requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)],
      scopeSummary: SUMMARY,
      extractionConfidence: 0.8,
    });
    const claude = new ScriptedClaude((asked) =>
      asked.includes('expertPositions') ? emptyReply() : read,
    );
    const failures: string[] = [];
    const result = await runPipeline({
      ...base,
      layers: ['L1', 'L2'],
      extractor: extractorFor(claude),
      onLayerFailure: (failure) => failures.push(`${failure.layer}: ${failure.reason}`),
    });
    expect(claude.requests).toHaveLength(PARTS);
    expect(result.outcome.status).toBe('degraded');
    expect(result.outcome.error).toMatch(/^L2: empty_response: /);
    expect(failures).toEqual(['L2: empty_response']);
    const l2 = result.outcome.requirements.filter((item) => item.layer === 'L2');
    expect(l2.map((item) => item.draft.key)).toEqual(['general_experience_years']);
    expect(result.readings).toEqual([
      expect.objectContaining({ layer: 'L2', summary: SUMMARY, confidence: 0.8 }),
    ]);
    // All three requests were answered by the provider, so all three are on the books.
    const report = result.outcome.layers.find((layer) => layer.layer === 'L2');
    expect(report?.usage.inputTokens).toBe(PARTS * 1000);
  });

  it('reads a source with one request where the schema is not compiled', async () => {
    const claude = new ScriptedClaude(
      answer({ requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)] }),
    );
    const result = await runPipeline({
      ...base,
      layers: ['L1', 'L2'],
      extractor: createExtractor(claude, {}, 'gateway'),
    });
    expect(claude.requests).toHaveLength(1);
    expect(askedOf(claude.requests[0])).toEqual(
      expect.arrayContaining(['requirements', 'expertPositions', 'evaluationCriteria']),
    );
    expect(result.outcome.requirements.filter((item) => item.layer === 'L2')).toHaveLength(1);
  });

  it('contains an exception thrown inside a layer as the error of that layer', async () => {
    const claude = new ScriptedClaude(new Error('socket hang up'));
    const result = await runPipeline({
      ...base,
      layers: ['L1', 'L2'],
      extractor: extractorFor(claude),
    });
    expect(result.outcome.error).toBe('L2: Error: socket hang up');
    expect(result.outcome.requirements).toHaveLength(2);
  });

  it('reads a document through L3 and grounds its quotes against that document', async () => {
    const quote =
      'The Consultant shall have a minimum of 5 years of experience in road supervision.';
    const claude = new ScriptedClaude(
      answer({
        requirements: [
          requirementRow('general_experience_years', quote, {
            expression: {
              kind: 'scalar',
              key: 'general_experience_years',
              op: '>=',
              value: 5,
              unit: 'years',
            },
          }),
        ],
        scopeSummary: SUMMARY,
      }),
    );
    const result = await runPipeline({
      ...base,
      layers: ['L3'],
      documents: [DOCUMENT],
      extractor: extractorFor(claude),
    });
    expect(result.outcome.requirements).toEqual([
      expect.objectContaining({ layer: 'L3', grounding: 'verified', sourceDocumentId: 'doc-tor' }),
    ]);
    expect(result.readings).toEqual([
      expect.objectContaining({ layer: 'L3', documentId: 'doc-tor', summary: SUMMARY }),
    ]);
  });

  it('records every model layer as unavailable without a model', async () => {
    const result = await runPipeline({ ...base, layers: ['L2', 'L3'], extractor: null });
    expect(result.outcome.status).toBe('failed');
    expect(result.outcome.problems).toEqual([
      'L2: not available in this deployment',
      'L3: not available in this deployment',
    ]);
  });
});

describe('referenceYearOf', () => {
  it('reads the publication year and refuses anything else', () => {
    expect(referenceYearOf('2025-03-01')).toBe(2025);
    expect(referenceYearOf(null)).toBeNull();
    expect(referenceYearOf('n/a')).toBeNull();
  });
});
