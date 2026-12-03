import { DEFAULT_KEY_CATALOGUE, RequirementExtractor } from '@pintell/ai/extraction';
import { describe, expect, it } from 'vitest';

import {
  answer,
  askedOf,
  PARTS,
  requirementRow,
  ScriptedClaude,
  userText,
} from './__fixtures__/claude.js';
import { type PipelineInput, runPipeline } from './pipeline.js';
import type { SpendGate } from './spend-cap.js';

const REVENUES =
  "A Participant's minimum average annual revenues for the given period of time shall be equivalent to EUR 2,000,000.";
const SOLVENCY =
  'A Participant shall not: be bankrupt; be insolvent or in liquidation proceedings.';
const ESHS =
  'A Participant shall demonstrate experience with the satisfactory execution of key ESHS measures in relation to a minimum of one (1) contract.';

/** An EBRD Section IV table as the document text stores it, one row a line. */
const SECTION_IV = [
  'Section IV. Eligibility and Qualification Criteria',
  'Table 2. Financial Situation',
  'Criteria | Requirement | Participant | Documents Required',
  `2.2 Average Annual Revenues | ${REVENUES} | Must meet requirement | Form FIN-1`,
  `2.3 Financial Solvency | ${SOLVENCY} | Must meet requirement | Documents issued by the authorities`,
  'Table 5. Environmental, Social, Health and Safety (ESHS)',
  `5.2 Specific ESHS Management Experience | ${ESHS} | Must meet requirement | Form ESH-2`,
].join('\n');

function input(claude: ScriptedClaude, overrides: Partial<PipelineInput> = {}): PipelineInput {
  return {
    layers: ['L3'],
    noticeBody: '',
    documents: [
      {
        id: 'criteria',
        kind: 'tor',
        url: 'https://example.test/section-iv',
        text: SECTION_IV,
        qualificationCriteria: true,
      },
    ],
    referenceYear: 2026,
    seedKeys: [],
    roleSlugs: [],
    keys: DEFAULT_KEY_CATALOGUE,
    extractor: new RequirementExtractor(claude, {}, { now: () => 0 }),
    ...overrides,
  };
}

const notesOf = (result: Awaited<ReturnType<typeof runPipeline>>) =>
  result.outcome.layers.find((layer) => layer.layer === 'L3')?.notes;

describe('reading the criteria table rows a reading missed', () => {
  it('asks once more for those rows alone and keeps what comes back', async () => {
    const claude = new ScriptedClaude(
      answer({ requirements: [requirementRow('annual_turnover_avg', REVENUES)] }),
      answer({
        requirements: [
          requirementRow('other:financial_solvency', SOLVENCY),
          requirementRow('specific_experience', ESHS),
        ],
      }),
    );
    const result = await runPipeline(input(claude));
    expect(claude.requests).toHaveLength(PARTS + 1);
    const again = claude.requests[PARTS];
    expect(askedOf(again)).toContain('requirements');
    expect(askedOf(again)).not.toContain('expertPositions');
    expect(userText(again)).toContain('2.3 Financial Solvency |');
    expect(userText(again)).toContain('Table 5. Environmental, Social, Health and Safety (ESHS)');
    expect(userText(again)).not.toContain('2.2 Average Annual Revenues |');
    expect(result.outcome.requirements.map((item) => item.draft.key)).toEqual([
      'annual_turnover_avg',
      'other:financial_solvency',
      'specific_experience',
    ]);
    // The second request's quotes are the document's own lines, so they verify against it.
    expect(result.outcome.requirements.every((item) => item.grounding !== 'not_found')).toBe(true);
    expect(notesOf(result)).toMatchObject({
      criteria_rows: 3,
      criteria_rows_missed: 2,
      criteria_rows_recovered: 2,
    });
  });

  it('asks nothing more when every row was read', async () => {
    const claude = new ScriptedClaude(
      answer({
        requirements: [
          requirementRow('annual_turnover_avg', REVENUES),
          requirementRow('other:financial_solvency', SOLVENCY),
          requirementRow('specific_experience', ESHS),
        ],
      }),
    );
    const result = await runPipeline(input(claude));
    expect(claude.requests).toHaveLength(PARTS);
    expect(notesOf(result)).toMatchObject({ criteria_rows: 3, criteria_rows_missed: 0 });
  });

  it('leaves a document not named as the criteria alone', async () => {
    const claude = new ScriptedClaude(answer());
    const plain = input(claude);
    const result = await runPipeline({
      ...plain,
      documents: plain.documents.map((document) => ({
        ...document,
        qualificationCriteria: false,
      })),
    });
    expect(claude.requests).toHaveLength(PARTS);
    expect(notesOf(result)).not.toHaveProperty('criteria_rows');
  });

  it('skips the second request past the spend ceiling, keeping the first reading', async () => {
    let covered = 0;
    const spend: SpendGate = {
      cover: () => Promise.resolve(covered++ === 0 ? null : 'daily'),
    };
    const claude = new ScriptedClaude(
      answer({ requirements: [requirementRow('annual_turnover_avg', REVENUES)] }),
    );
    const result = await runPipeline(input(claude, { spend }));
    expect(claude.requests).toHaveLength(PARTS);
    expect(result.outcome.requirements).toHaveLength(1);
    expect(notesOf(result)).toMatchObject({
      criteria_rows_missed: 2,
      criteria_rows_reread_skipped: 1,
    });
  });
});
