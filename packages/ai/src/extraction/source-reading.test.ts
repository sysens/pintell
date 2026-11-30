import { RateLimitError } from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import { refusal, ScriptedClaude } from '../__fixtures__/claude.js';
import { answer, expertRow, requirementRow, SUMMARY } from './__fixtures__/answers.js';
import { BACKGROUND, QUALIFICATION_SECTION, REAL_QUOTE } from './__fixtures__/texts.js';
import { readDocument } from './document-reader.js';
import { planDocument } from './documents.js';
import { type ExtractionRequest, RequirementExtractor } from './requirement-extractor.js';

// On Anthropic's API the one schema that held the whole answer is refused, so
// a source is read by three requests sent together: the script below is in
// the order they are asked — requirements, positions, selection.

const ROLES = ['team-leader'];
const SOURCE: ExtractionRequest = {
  sourceText: `${BACKGROUND} ${QUALIFICATION_SECTION}`,
  kind: 'document',
  roleSlugs: ROLES,
};
const CRITERION = {
  evidenceQuote: REAL_QUOTE,
  criterion: 'Experience',
  weightPercent: 40,
  part: 'firm_experience',
  maxPoints: 40,
  passThreshold: null,
  evidenceRequired: null,
};
const requirements = (confidence = 0.9) =>
  answer({
    requirements: [requirementRow('general_experience_years', REAL_QUOTE)],
    extractionConfidence: confidence,
  });
const positions = (confidence = 0.9) =>
  answer({
    expertPositions: [expertRow('Team Leader', 'team-leader', REAL_QUOTE)],
    extractionConfidence: confidence,
  });
const selection = (confidence = 0.9) =>
  answer({
    evaluationCriteria: [CRITERION],
    requiredDocuments: [{ evidenceQuote: REAL_QUOTE, name: 'Company profile' }],
    scopeSummary: SUMMARY,
    extractionConfidence: confidence,
  });

function compiled(client: ScriptedClaude): RequirementExtractor {
  return new RequirementExtractor(client, {}, { now: () => 0 });
}
const lists = (client: ScriptedClaude, index: number) =>
  Object.keys(client.request(index).output_config?.format?.schema.properties ?? {});

describe('the requests of a reading', () => {
  it('are the three parts where the schema is compiled, and one where it is not', () => {
    const direct = compiled(new ScriptedClaude([]));
    expect(direct.requests()).toEqual(['requirements', 'positions', 'selection']);
    expect(direct.requests('all')).toEqual(['requirements', 'positions', 'selection']);
    expect(direct.requests('positions')).toEqual(['positions']);
    expect(direct.requests('selection')).toEqual(['selection']);
    const gateway = new RequirementExtractor(new ScriptedClaude([]), {}, { schemaCompiled: false });
    expect(gateway.requests()).toEqual(['all']);
    expect(gateway.requests('positions')).toEqual(['positions']);
  });
});

describe('reading a source in parts', () => {
  it('sends three requests over the same text, each with its own lists and instruction', async () => {
    const client = new ScriptedClaude([requirements(), positions(), selection()]);
    await compiled(client).read(SOURCE);
    expect(client.calls).toBe(3);
    expect(lists(client, 0)).toEqual(['requirements', 'extractionConfidence']);
    expect(lists(client, 1)).toEqual(['expertPositions', 'extractionConfidence']);
    expect(lists(client, 2)).toContain('evaluationCriteria');
    for (const index of [0, 1, 2]) {
      expect(client.userText(index)).toContain(`<source>\n${SOURCE.sourceText}\n</source>`);
      expect(client.request(index).system).toEqual(client.request(0).system);
    }
    expect(client.userText(0)).toContain('Only the qualification criteria are wanted');
    expect(client.userText(1)).toContain('Only the expert positions are wanted');
    expect(client.userText(2)).toContain('Only how the selection is run is wanted');
  });

  it('asks for the summary once, of the request that carries it', async () => {
    const client = new ScriptedClaude([requirements(), positions(), selection()]);
    await compiled(client).read(SOURCE);
    expect(lists(client, 2)).toContain('scopeSummary');
    const chunks = new ScriptedClaude([requirements(), positions(), selection()]);
    await compiled(chunks).read({
      ...SOURCE,
      kind: 'document_chunk',
      chunk: { index: 1, total: 4 },
    });
    expect(lists(chunks, 2)).not.toContain('scopeSummary');
    expect(chunks.userText(2)).toContain('This call does not ask for a scope summary.');
    expect(chunks.userText(0)).not.toContain('This call does not ask for a scope summary.');
  });

  it('gives back one answer: every list, the summary, the least confidence', async () => {
    const client = new ScriptedClaude([requirements(0.95), positions(0.6), selection(0.9)]);
    const reading = await compiled(client).read(SOURCE);
    expect(reading.failure).toBeNull();
    expect(reading.answered).toBe(3);
    expect(reading.output.requirements.map((row) => row.key)).toEqual(['general_experience_years']);
    expect(reading.output.expertPositions.map((row) => row.title)).toEqual(['Team Leader']);
    expect(reading.output.evaluationCriteria).toHaveLength(1);
    expect(reading.output.requiredDocuments).toHaveLength(1);
    expect(reading.output.scopeSummary).toEqual(SUMMARY);
    expect(reading.output.extractionConfidence).toBe(0.6);
    expect(reading.output.needsReview).toBe(true);
  });

  it('takes from each request only what it was asked for', async () => {
    // A model that answers a part with lists of another: they were not asked for and are not read.
    const everything = () =>
      answer({
        requirements: [requirementRow('general_experience_years', REAL_QUOTE)],
        expertPositions: [expertRow('Team Leader', 'team-leader', REAL_QUOTE)],
        evaluationCriteria: [CRITERION],
        requiredDocuments: [{ evidenceQuote: REAL_QUOTE, name: 'Company profile' }],
      });
    const client = new ScriptedClaude([everything(), everything(), everything()]);
    const reading = await compiled(client).read(SOURCE);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.expertPositions).toHaveLength(1);
    expect(reading.output.evaluationCriteria).toHaveLength(1);
    expect(reading.output.requiredDocuments).toHaveLength(1);
    expect(reading.output.duplicatesDropped).toBe(0);
  });

  it('records every request that was billed', async () => {
    const client = new ScriptedClaude([
      answer({}, { input: 1000, output: 200, cacheRead: 0 }),
      answer({}, { input: 1000, output: 300, cacheRead: 0 }),
      answer({}, { input: 1000, output: 100, cacheRead: 0 }),
    ]);
    const reading = await compiled(client).read(SOURCE);
    expect(reading.calls).toHaveLength(3);
    expect(reading.calls.map((call) => call.usage.outputTokens)).toEqual([200, 300, 100]);
  });

  it('keeps what the other requests read when one fails, and reports the failure', async () => {
    const client = new ScriptedClaude([requirements(), refusal(), selection()]);
    const reading = await compiled(client).read(SOURCE);
    expect(reading.failure?.reason).toBe('refused');
    expect(reading.answered).toBe(2);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.expertPositions).toEqual([]);
    expect(reading.output.scopeSummary).toEqual(SUMMARY);
    // The refusal was answered by the provider, so its call is on the books too.
    expect(reading.calls).toHaveLength(3);
  });

  it('reads nothing, and bills nothing, when no request is answered', async () => {
    const down = () => new RateLimitError(429, undefined, 'rate limited', new Headers());
    const reading = await compiled(new ScriptedClaude([down(), down(), down()])).read(SOURCE);
    expect(reading.failure?.reason).toBe('rate_limited');
    expect(reading.answered).toBe(0);
    expect(reading.calls).toEqual([]);
    expect(reading.output.requirements).toEqual([]);
    expect(reading.output.needsReview).toBe(false);
  });

  it('is one request for a reading that wants one part', async () => {
    const client = new ScriptedClaude([positions()]);
    const reading = await compiled(client).read({ ...SOURCE, answer: 'positions' });
    expect(client.calls).toBe(1);
    expect(reading.output.expertPositions).toHaveLength(1);
    expect(reading.answered).toBe(1);
  });

  it('is one request for everything where the schema is not compiled', async () => {
    const client = new ScriptedClaude([
      answer({
        requirements: [requirementRow('general_experience_years', REAL_QUOTE)],
        expertPositions: [expertRow('Team Leader', 'team-leader', REAL_QUOTE)],
        scopeSummary: SUMMARY,
      }),
    ]);
    const gateway = new RequirementExtractor(client, {}, { now: () => 0, schemaCompiled: false });
    const reading = await gateway.read(SOURCE);
    expect(client.calls).toBe(1);
    expect(lists(client, 0)).toContain('requirements');
    expect(lists(client, 0)).toContain('expertPositions');
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.expertPositions).toHaveLength(1);
  });
});

describe('reading a document in parts', () => {
  const CHUNKED = { wholeDocumentChars: 0, chunkChars: 700, maxChunks: 2 };
  const LONG = `${QUALIFICATION_SECTION} `.repeat(6);
  const read = (client: ScriptedClaude, text: string, options = {}) =>
    readDocument(compiled(client), { plan: planDocument(text, options), roleSlugs: ROLES });

  it('reads a whole document with three requests', async () => {
    const client = new ScriptedClaude([requirements(), positions(), selection()]);
    const reading = await read(client, SOURCE.sourceText);
    expect(client.calls).toBe(3);
    expect(reading.chunksRead).toBe(1);
    expect(reading.answered).toBe(3);
    expect(reading.calls).toHaveLength(3);
    expect(reading.usage.inputTokens).toBe(3 * 1400);
    expect(reading.output.scopeSummary).toEqual(SUMMARY);
  });

  it('asks a whole document for no summary when the caller keeps none', async () => {
    const client = new ScriptedClaude([requirements(), positions(), selection()]);
    await readDocument(compiled(client), {
      plan: planDocument(SOURCE.sourceText),
      roleSlugs: ROLES,
      withScopeSummary: false,
    });
    expect(client.calls).toBe(3);
    expect(lists(client, 2)).toContain('evaluationCriteria');
    expect(lists(client, 2)).not.toContain('scopeSummary');
    expect(client.userText(2)).toContain('This call does not ask for a scope summary.');
  });

  it('reads every chunk with three requests and merges what they repeat', async () => {
    const client = new ScriptedClaude([
      requirements(),
      positions(),
      selection(),
      requirements(),
      positions(),
      selection(),
    ]);
    const reading = await read(client, LONG, CHUNKED);
    expect(client.calls).toBe(6);
    expect(reading.chunksRead).toBe(2);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.expertPositions).toHaveLength(1);
    expect(reading.output.evaluationCriteria).toHaveLength(1);
    // Each list of the second chunk restated the first.
    expect(reading.output.duplicatesDropped).toBe(4);
  });

  it('stops at the chunk a request failed in, keeping what that chunk did read', async () => {
    const client = new ScriptedClaude([requirements(0.5), refusal(), selection()]);
    const reading = await read(client, LONG, CHUNKED);
    expect(client.calls).toBe(3);
    expect(reading.failure?.reason).toBe('refused');
    expect(reading.chunksRead).toBe(0);
    expect(reading.chunksAborted).toBe(1);
    expect(reading.answered).toBe(2);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.evaluationCriteria).toHaveLength(1);
    expect(reading.output.extractionConfidence).toBe(0.5);
  });
});
