import type { ClaudeClient, ClaudeMessage, ClaudeRequest } from '@pintell/ai';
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

/** Eight rows, each stating one condition in a sentence of its own. */
const ROW_NUMBERS = ['2.1', '2.2', '2.3', '2.4', '3.1', '3.2', '4.1', '4.2'];
const sentence = (number: string) => `A Participant shall meet condition ${number}.`;
const EIGHT_ROWS = [
  'Table 2. Criteria',
  ...ROW_NUMBERS.map(
    (number) =>
      `${number} Criterion | ${sentence(number)} | Must meet requirement | Form ${number}`,
  ),
].join('\n');

/**
 * A model that reads the rows it is shown and returns only the first few, as
 * the real one does with a long list: `first` of them for the whole document,
 * `perRequest` for a request about some rows.
 */
class PartialTableModel implements ClaudeClient {
  readonly sources: string[] = [];

  constructor(
    private readonly first: number,
    private readonly perRequest: number,
  ) {}

  send(request: ClaudeRequest): Promise<ClaudeMessage> {
    const source = /<source>\n([\s\S]*)\n<\/source>/u.exec(userText(request))?.[1] ?? '';
    const shown = ROW_NUMBERS.filter((number) => source.includes(`${number} Criterion |`));
    const whole = shown.length === ROW_NUMBERS.length;
    if (askedOf(request).includes('requirements')) {
      this.sources.push(source);
    }
    const returned = shown.slice(0, whole ? this.first : this.perRequest);
    return Promise.resolve(
      answer({
        requirements: returned.map((number) =>
          requirementRow(`other:condition_${number.replace('.', '_')}`, sentence(number)),
        ),
      }),
    );
  }
}

function input(claude: ClaudeClient, overrides: Partial<PipelineInput> = {}): PipelineInput {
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

  it('asks five rows at a time, then once more for the rows still left out', async () => {
    const model = new PartialTableModel(2, 2);
    const eight = input(model);
    const result = await runPipeline({
      ...eight,
      documents: eight.documents.map((document) => ({ ...document, text: EIGHT_ROWS })),
    });
    // The whole document (one requirements request), then 2.3-4.1 and 4.2, then 3.1-4.1.
    const shown = model.sources.map((source) =>
      ROW_NUMBERS.filter((number) => source.includes(`${number} Criterion |`)),
    );
    expect(shown).toEqual([
      ROW_NUMBERS,
      ['2.3', '2.4', '3.1', '3.2', '4.1'],
      ['4.2'],
      ['3.1', '3.2', '4.1'],
    ]);
    expect(result.outcome.requirements).toHaveLength(7);
    expect(notesOf(result)).toMatchObject({
      criteria_rows: 8,
      criteria_rows_missed: 6,
      criteria_rows_recovered: 5,
      criteria_reread_requests: 3,
    });
  });

  it('asks no second round when the first recovered nothing', async () => {
    const model = new PartialTableModel(2, 0);
    const eight = input(model);
    const result = await runPipeline({
      ...eight,
      documents: eight.documents.map((document) => ({ ...document, text: EIGHT_ROWS })),
    });
    expect(model.sources).toHaveLength(3);
    expect(notesOf(result)).toMatchObject({
      criteria_rows_missed: 6,
      criteria_rows_recovered: 0,
      criteria_reread_requests: 2,
    });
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
