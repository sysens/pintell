import { APIConnectionError } from '@anthropic-ai/sdk';
import { EMPTY_POSITION_PROFILE } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { message, refusal, ScriptedClaude } from '../__fixtures__/claude.js';
import { answer, expertRow, requirementRow, SUMMARY } from './__fixtures__/answers.js';
import {
  IRREGULAR_NOTICE,
  REAL_NOTICE,
  TURNOVER_QUOTE,
  YEARS_QUOTE,
} from './__fixtures__/texts.js';
import { EXTRACTION_SYSTEM_PROMPT, PROMPT_VERSION } from './prompt/system-prompt.js';
import { type ExtractionRequest, RequirementExtractor } from './requirement-extractor.js';

const ROLES = ['team-leader', 'resettlement-specialist'];
const NOTICE: ExtractionRequest = {
  sourceText: IRREGULAR_NOTICE,
  kind: 'notice_body',
  roleSlugs: ROLES,
};

function extractor(client: ScriptedClaude): RequirementExtractor {
  return new RequirementExtractor(client, {}, { now: () => 0 });
}

describe('reading the notice', () => {
  it('returns a criterion no rule could reach, with the Module 1 fields beside it', async () => {
    const client = new ScriptedClaude([
      answer({
        requirements: [requirementRow('general_experience_years', YEARS_QUOTE)],
        evaluationCriteria: [
          {
            evidenceQuote: YEARS_QUOTE,
            criterion: 'Experience',
            weightPercent: 40,
            part: 'firm_experience',
            maxPoints: 40,
            passThreshold: -5,
            evidenceRequired: ' List of similar assignments ',
          },
        ],
        requiredDocuments: [{ evidenceQuote: YEARS_QUOTE, name: 'Company profile' }],
        scopeSummary: SUMMARY,
        extractionConfidence: 0.85,
      }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.requirements.map((row) => row.key)).toEqual(['general_experience_years']);
    // A negative threshold is no answer, and the evidence is trimmed.
    expect(result.value.evaluationCriteria[0]).toMatchObject({
      part: 'firm_experience',
      maxPoints: 40,
      passThreshold: null,
      evidenceRequired: 'List of similar assignments',
    });
    expect(result.value.requiredDocuments[0]?.name).toBe('Company profile');
    expect(result.value.scopeSummary).toEqual(SUMMARY);
    expect(result.value.needsReview).toBe(false);
  });

  it('keeps a preference a preference', async () => {
    const quote =
      'Experience in projects funded or supervised by international organizations (e.g., World Bank, UNESCO, EU) is desirable.';
    const client = new ScriptedClaude([
      answer({
        requirements: [
          requirementRow('specific_experience', quote, { isMandatory: false, importance: 'low' }),
        ],
      }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.ok && result.value.requirements[0]).toMatchObject({
      isMandatory: false,
      importance: 'low',
    });
  });

  it('records what the call cost where the run reads it', async () => {
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('general_experience_years', YEARS_QUOTE)] }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.meta).toMatchObject({
      model: 'claude-haiku-4-5',
      promptVersion: PROMPT_VERSION,
      usage: { inputTokens: 1400, outputTokens: 260, cacheReadInputTokens: 1100 },
    });
    expect(result.meta?.costUsd).toBeGreaterThan(0);
  });

  it('routes a low-confidence answer to review', async () => {
    const client = new ScriptedClaude([answer({ extractionConfidence: 0.4 })]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.ok && result.value.needsReview).toBe(true);
  });

  it('keeps an unfindable quote so grounding can count it', async () => {
    const invented = 'The Consultant must hold a valid ISO 9001 certificate.';
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('quality_certification', invented)] }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.ok && result.value.requirements.map((row) => row.evidenceQuote)).toEqual([
      invented,
    ]);
  });
});

describe('keys', () => {
  it('namespaces a free key rather than dropping the row (R9)', async () => {
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('Museum Experience', YEARS_QUOTE)] }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.ok && result.value.requirements[0]?.key).toBe('other:museum_experience');
  });

  it('drops an excluded key that comes back anyway, and counts it', async () => {
    const other =
      'Participation as a contractor in at least two (2) contracts within the last ten (10) years (2016-2025).';
    const client = new ScriptedClaude([
      answer({
        requirements: [
          requirementRow('annual_turnover_avg', TURNOVER_QUOTE),
          requirementRow('similar_contracts_count', other),
        ],
      }),
    ]);
    const result = await extractor(client).extract({
      sourceText: REAL_NOTICE,
      kind: 'notice_body',
      roleSlugs: ROLES,
      excludeKeys: ['annual_turnover_avg'],
      referenceYear: 2026,
    });
    expect(result.ok && result.value.requirements.map((row) => row.key)).toEqual([
      'similar_contracts_count',
    ]);
    expect(result.ok && result.value.excludedKeysReturned).toBe(1);
    expect(client.userText(0)).toContain('annual_turnover_avg');
  });
});

describe('expert positions', () => {
  it('come back beside the requirements, never among them', async () => {
    const client = new ScriptedClaude([
      answer({
        requirements: [requirementRow('general_experience_years', YEARS_QUOTE)],
        expertPositions: [
          expertRow('Team Leader', 'team-leader', YEARS_QUOTE, {
            count: 2,
            minimumQualifications: 'Master’s degree, 10 years of experience',
            personMonths: 12,
            assessment: 'pass_fail',
          }),
        ],
      }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.ok && result.value.requirements).toHaveLength(1);
    expect(result.ok && result.value.expertPositions).toEqual([
      {
        evidenceQuote: YEARS_QUOTE,
        title: 'Team Leader',
        roleSlug: 'team-leader',
        count: 2,
        isMandatory: true,
        minimumQualifications: 'Master’s degree, 10 years of experience',
        personMonths: 12,
        assessment: 'pass_fail',
        // The source stated nothing of the profile, and none of it was guessed.
        ...EMPTY_POSITION_PROFILE,
      },
    ]);
  });

  it('clamp an absurd count and unmap a role the taxonomy does not have', async () => {
    const client = new ScriptedClaude([
      answer({
        expertPositions: [expertRow('Team Leader', 'astronaut', YEARS_QUOTE, { count: 5000 })],
      }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result.ok && result.value.expertPositions[0]).toMatchObject({
      count: 100,
      roleSlug: null,
    });
  });
});

describe('rows that cannot be used', () => {
  it('drops a row with no quote, no key or a broken tree — and says why', async () => {
    const client = new ScriptedClaude([
      answer({
        requirements: [
          requirementRow('general_experience_years', ''),
          requirementRow('', YEARS_QUOTE),
          requirementRow('specific_experience', YEARS_QUOTE, { expression: { type: 'scalar' } }),
          requirementRow('general_experience_years', YEARS_QUOTE),
          requirementRow('general_experience_years', YEARS_QUOTE),
        ],
        expertPositions: [expertRow('Team Leader', 'team-leader', '  ')],
      }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    if (!result.ok) {
      throw new Error(result.message);
    }
    expect(result.value.requirements.map((row) => row.key)).toEqual(['general_experience_years']);
    expect(result.value.rejected.map((row) => [row.section, row.index])).toEqual([
      ['requirements', 0],
      ['requirements', 1],
      ['requirements', 2],
      ['expertPositions', 0],
    ]);
    expect(result.value.duplicatesDropped).toBe(1);
  });
});

describe('degradation is data', () => {
  it('reports a refusal and yields nothing', async () => {
    const result = await extractor(new ScriptedClaude([refusal()])).extract(NOTICE);
    expect(result).toMatchObject({ ok: false, reason: 'refused' });
  });

  it('reports unparseable text as invalid JSON, not a crash', async () => {
    const result = await extractor(new ScriptedClaude([message('{not json at all')])).extract(
      NOTICE,
    );
    expect(result).toMatchObject({ ok: false, reason: 'invalid_json' });
    expect(result.meta).not.toBeNull();
  });

  it('reports an answer with none of its lists as invalid output', async () => {
    const result = await extractor(
      new ScriptedClaude([message('{"extractionConfidence": 0.9}')]),
    ).extract(NOTICE);
    expect(result).toMatchObject({ ok: false, reason: 'invalid_output' });
  });

  it('reports a dead connection as a transport failure', async () => {
    const client = new ScriptedClaude([
      new APIConnectionError({ message: 'connection reset by peer' }),
    ]);
    const result = await extractor(client).extract(NOTICE);
    expect(result).toMatchObject({ ok: false, reason: 'connection', meta: null });
  });

  it('refuses to spend a request on an empty source (a caller bug)', () => {
    expect(() =>
      extractor(new ScriptedClaude([])).buildRequest({ ...NOTICE, sourceText: ' ' }),
    ).toThrow(RangeError);
  });
});

describe('the request', () => {
  it('keeps the system prompt byte-identical and cached across notices', async () => {
    const client = new ScriptedClaude([answer(), answer()]);
    await extractor(client).extract(NOTICE);
    await extractor(client).extract({
      sourceText: REAL_NOTICE,
      kind: 'notice_body',
      roleSlugs: ROLES,
      referenceYear: 2026,
    });
    expect(client.request(0).system).toEqual(client.request(1).system);
    expect(client.request(0).system).toEqual([
      { type: 'text', text: EXTRACTION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
    ]);
    expect(client.request(0).output_config?.format?.schema).toBe(
      client.request(1).output_config?.format?.schema,
    );
  });

  it('shows the model the canonical text it was given, inside the data block', async () => {
    const client = new ScriptedClaude([answer()]);
    await extractor(client).extract(NOTICE);
    expect(client.userText(0)).toContain(`<source>\n${IRREGULAR_NOTICE}\n</source>`);
  });

  it('asks chunks for no summary and leaves the field out of their schema', () => {
    const request = extractor(new ScriptedClaude([])).buildRequest({
      sourceText: YEARS_QUOTE,
      kind: 'document_chunk',
      roleSlugs: ROLES,
      chunk: { index: 2, total: 5 },
    });
    expect(Object.keys(request.output_config?.format?.schema.properties ?? {})).not.toContain(
      'scopeSummary',
    );
    const turn = request.messages[0]?.content;
    expect(typeof turn === 'string' && turn.includes('part 2 of 5')).toBe(true);
  });
});
