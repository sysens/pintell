import { describe, expect, it } from 'vitest';

import { jsonMessage, ScriptedClaude } from '../__fixtures__/claude.js';
import { expertRow, requirementRow, SUMMARY } from './__fixtures__/answers.js';
import { BACKGROUND, QUALIFICATION_SECTION, REAL_QUOTE } from './__fixtures__/texts.js';
import { answerEnvelopeSchema } from './answer-envelope.js';
import { readDocument } from './document-reader.js';
import { planDocument } from './documents.js';
import { type ExtractionRequest, RequirementExtractor } from './requirement-extractor.js';

// A model gateway carries the output schema as an instruction, not a grammar,
// and its answers come back with lists left out or written as text. These are
// the shapes production saw on 2026-11-23, rows filled in.

const SOURCE: ExtractionRequest = {
  sourceText: `${BACKGROUND} ${QUALIFICATION_SECTION}`,
  kind: 'notice_body',
  roleSlugs: ['team-leader'],
};
const REQUIREMENT = requirementRow('general_experience_years', REAL_QUOTE);
const POSITION = expertRow('Team Leader', 'team-leader', REAL_QUOTE);
const DOCUMENT = { evidenceQuote: REAL_QUOTE, name: 'Company profile' };

function gateway(...payloads: object[]): RequirementExtractor {
  const client = new ScriptedClaude(payloads.map((payload) => jsonMessage(payload)));
  return new RequirementExtractor(client, {}, { now: () => 0, schemaCompiled: false });
}

describe('a gateway answer that lost a list', () => {
  it('keeps the lists it gave and names the ones it left out', async () => {
    // The answer stopped after its first list: no positions, criteria, documents or confidence.
    const result = await gateway({ requirements: [REQUIREMENT], scopeSummary: SUMMARY }).extract(
      SOURCE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.requirements.map((row) => row.key)).toEqual(['general_experience_years']);
    expect(result.value.scopeSummary).toEqual(SUMMARY);
    expect(result.value.expertPositions).toEqual([]);
    expect(result.value.lost).toEqual([
      { part: 'expertPositions', received: 'missing' },
      { part: 'evaluationCriteria', received: 'missing' },
      { part: 'requiredDocuments', received: 'missing' },
      { part: 'extractionConfidence', received: 'missing' },
    ]);
    // An answer that does not rate itself is held for review like an unsure one.
    expect(result.value.extractionConfidence).toBe(0);
    expect(result.value.needsReview).toBe(true);
  });

  it('reads a list written as text as empty, and says what stood there', async () => {
    const result = await gateway({
      requirements: [REQUIREMENT],
      expertPositions: [POSITION],
      evaluationCriteria: 'Not stated in the notice.',
      requiredDocuments: [DOCUMENT],
      extractionConfidence: 0.8,
    }).extract(SOURCE);
    expect(result).toMatchObject({
      ok: true,
      value: {
        evaluationCriteria: [],
        requiredDocuments: [expect.objectContaining({ name: 'Company profile' })],
        extractionConfidence: 0.8,
        lost: [{ part: 'evaluationCriteria', received: 'a string' }],
        rejected: [],
      },
    });
  });

  it("makes the lost list the reading's failure, beside the rows it kept", async () => {
    const reading = await gateway({
      requirements: [REQUIREMENT],
      expertPositions: null,
      evaluationCriteria: [],
      requiredDocuments: [DOCUMENT],
      extractionConfidence: 0.9,
    }).read(SOURCE);
    expect(reading.answered).toBe(1);
    expect(reading.calls).toHaveLength(1);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.requiredDocuments).toHaveLength(1);
    expect(reading.failure).toEqual({
      reason: 'invalid_output',
      message: 'The answer gave no list for expertPositions (null); the lists it gave are kept.',
    });
  });

  it('loses no row when only its confidence is missing, and is no failure', async () => {
    const reading = await gateway({
      requirements: [REQUIREMENT],
      expertPositions: [POSITION],
      evaluationCriteria: [],
      requiredDocuments: [],
    }).read(SOURCE);
    expect(reading.failure).toBeNull();
    expect(reading.output.expertPositions).toHaveLength(1);
    expect(reading.output.lost).toEqual([{ part: 'extractionConfidence', received: 'missing' }]);
    expect(reading.output.needsReview).toBe(true);
  });

  it('is no answer at all when it gives none of its lists', async () => {
    const result = await gateway({ extractionConfidence: 0.9 }).extract(SOURCE);
    expect(result).toMatchObject({ ok: false, reason: 'invalid_output' });
    expect(!result.ok && result.message).toContain(
      'requirements: expected a list, received missing',
    );
    const notAnObject = await gateway([REQUIREMENT]).extract(SOURCE);
    expect(notAnObject).toMatchObject({ ok: false, reason: 'invalid_output' });
  });

  it('keeps a chunk’s rows and stops the document there, as a failed request does', async () => {
    const plan = planDocument(`${BACKGROUND} ${QUALIFICATION_SECTION}`);
    const reading = await readDocument(
      gateway({ requirements: [REQUIREMENT], expertPositions: [POSITION] }),
      { plan, roleSlugs: ['team-leader'] },
    );
    expect(reading.answered).toBe(1);
    expect(reading.output.requirements).toHaveLength(1);
    expect(reading.output.expertPositions).toHaveLength(1);
    expect(reading.failure?.message).toBe(
      'The answer gave no list for evaluationCriteria (missing), requiredDocuments (missing); ' +
        'the lists it gave are kept.',
    );
    expect(reading.output.lost.map((item) => item.part)).toEqual([
      'evaluationCriteria',
      'requiredDocuments',
      'extractionConfidence',
    ]);
  });
});

describe('the lists a part answers for', () => {
  it('are the only ones it can lose', () => {
    // The positions part is not asked for requirements: their absence is no loss.
    expect(
      answerEnvelopeSchema('positions').parse({ expertPositions: [], extractionConfidence: 1 })
        .lost,
    ).toEqual([]);
    const selection = answerEnvelopeSchema('selection').parse({
      evaluationCriteria: [],
      scopeSummary: SUMMARY,
      extractionConfidence: 1,
    });
    expect(selection.lost).toEqual([{ part: 'requiredDocuments', received: 'missing' }]);
    expect(selection.scopeSummary).toEqual(SUMMARY);
  });

  it('fail a part whose only list is lost, as before', () => {
    const parsed = answerEnvelopeSchema('positions').safeParse({
      expertPositions: 'none',
      extractionConfidence: 1,
    });
    expect(parsed.success).toBe(false);
  });
});
