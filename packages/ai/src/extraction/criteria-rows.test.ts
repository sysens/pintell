import { RateLimitError } from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';

import { ScriptedClaude } from '../__fixtures__/claude.js';
import { answer, requirementRow } from './__fixtures__/answers.js';
import { criteriaRows, MAX_REREAD_CHARS, rowsExtract, rowsWithoutQuote } from './criteria-rows.js';
import { readDocument, rereadRows } from './document-reader.js';
import { planDocument } from './documents.js';
import { RequirementExtractor } from './requirement-extractor.js';

/** An EBRD Section IV as the document text stores it (`canonicalLines`): contents, then the tables. */
const SECTION_IV = [
  'Section IV. Eligibility and Qualification Criteria',
  '2.1 Historical Financial Performance 4',
  '2.3 Financial Solvency 5',
  'Table 2. Financial Situation',
  'Criteria | Requirement | Participant | Documents Required',
  'Single Entity | Joint Venture, Consortium or Association',
  'Period: from 01/2023 to 12/2025',
  '2.1 Historical Financial Performance | Financial soundness shall be demonstrated by annual financial statements: confirmed by audit statements. | Must meet requirement | Must meet requirement | Form FIN-1',
  "2.2 Average Annual Revenues | A Participant's minimum average annual revenues for the given period of time shall be equivalent to EUR 2,000,000. | Must meet requirement | Must meet requirement | Form FIN-1",
  '2.3 Financial Solvency | A Participant shall not: be bankrupt; be insolvent or in liquidation proceedings. | Must meet requirement | Must meet requirement | Documents issued by the relevant authorities',
  'Table 5. Environmental, Social, Health and Safety (ESHS)',
  'Criteria | Requirement | Participant | Documents Required',
  '5.2 Specific ESHS Management Experience | A Participant shall demonstrate experience with the satisfactory execution of key ESHS measures in relation to a minimum of one (1) contract.',
  "A contract under the Bank's ESHS policy counts. | Must meet requirement | N/A | Form ESH-2",
  '6.3 Personnel records | The Client may ask for the CVs. | N/A',
].join('\n');

const QUOTE_2_2 =
  "A Participant's minimum average annual revenues for the given period of time shall be equivalent to EUR 2,000,000.";
const QUOTE_2_3 =
  'A Participant shall not: be bankrupt; be insolvent or in liquidation proceedings.';

describe('criteriaRows', () => {
  it('finds the numbered rows a bidder must meet, not the contents page or a row with none', () => {
    expect(criteriaRows(SECTION_IV).map((row) => row.number)).toEqual(['2.1', '2.2', '2.3', '5.2']);
  });

  it('runs a row over its cell paragraphs, up to the next row or table', () => {
    const rows = criteriaRows(SECTION_IV);
    expect(rows.find((row) => row.number === '5.2')?.lines).toHaveLength(2);
    expect(rows.find((row) => row.number === '2.3')?.lines).toHaveLength(1);
  });

  it("keeps each row's table heading, for the rows after the first too", () => {
    const rows = criteriaRows(SECTION_IV);
    expect(rows.find((row) => row.number === '2.2')?.context).toContain(
      'Period: from 01/2023 to 12/2025',
    );
    expect(rows.find((row) => row.number === '5.2')?.context).toContain(
      'Table 5. Environmental, Social, Health and Safety (ESHS)',
    );
  });

  it('reads the Russian copies, which write "Должно отвечать требованию"', () => {
    const russian = ['1.1', '2.1', '2.3'].map(
      (number) =>
        `${number} Критерий | Участник должен соответствовать. | Должно отвечать требованию | Н/П`,
    );
    expect(criteriaRows(russian.join('\n')).map((row) => row.number)).toEqual([
      '1.1',
      '2.1',
      '2.3',
    ]);
  });

  it('is no table with fewer than three such rows', () => {
    const two = SECTION_IV.split('\n')
      .filter((line) => !/^(?:2\.[12]|5\.2) /u.test(line))
      .join('\n');
    expect(criteriaRows(two)).toEqual([]);
    expect(criteriaRows('1.1 Background\nThe Client is a utility.')).toEqual([]);
  });
});

describe('rowsWithoutQuote', () => {
  it('counts a row quoted by a sentence or as a whole line, and not by an altered quote', () => {
    const rows = criteriaRows(SECTION_IV);
    const wholeRow =
      SECTION_IV.split('\n').find((line) =>
        line.startsWith('2.1 Historical Financial Performance |'),
      ) ?? '';
    const missed = rowsWithoutQuote(rows, [
      QUOTE_2_2,
      wholeRow,
      'A Participant must not be bankrupt.',
    ]);
    expect(missed.map((row) => row.number)).toEqual(['2.3', '5.2']);
  });
});

describe('rowsExtract', () => {
  it("shows each row under its table's heading, written once, in the document's own lines", () => {
    const rows = criteriaRows(SECTION_IV);
    const extract = rowsExtract(rows.filter((row) => ['2.2', '2.3', '5.2'].includes(row.number)));
    const lines = extract.split('\n');
    expect(lines.filter((line) => line === 'Table 2. Financial Situation')).toHaveLength(1);
    expect(lines).toContain('Table 5. Environmental, Social, Health and Safety (ESHS)');
    expect(extract).not.toContain('2.1 Historical Financial Performance |');
    const source = new Set(SECTION_IV.split('\n'));
    expect(lines.every((line) => source.has(line))).toBe(true);
  });

  it(`stops before ${String(MAX_REREAD_CHARS)} characters`, () => {
    const long = Array.from(
      { length: 400 },
      (_, index) =>
        `${String(Math.floor(index / 10) + 1)}.${String(index % 10)} Row | ${'A Participant shall comply. '.repeat(4)}| Must meet requirement`,
    ).join('\n');
    const extract = rowsExtract(criteriaRows(long));
    expect(extract.length).toBeLessThanOrEqual(MAX_REREAD_CHARS);
    expect(extract.length).toBeGreaterThan(MAX_REREAD_CHARS / 2);
  });
});

describe('rereadRows', () => {
  async function readThenReread(client: ScriptedClaude) {
    const extractor = new RequirementExtractor(client, {}, { now: () => 0 });
    const reading = await readDocument(extractor, {
      plan: planDocument(SECTION_IV),
      roleSlugs: [],
      answer: 'requirements',
    });
    const missed = rowsWithoutQuote(
      criteriaRows(SECTION_IV),
      reading.output.requirements.map((row) => row.evidenceQuote),
    );
    const answered = await rereadRows(extractor, reading, {
      extract: rowsExtract(missed),
      roleSlugs: [],
    });
    return { reading, missed, answered };
  }

  it('asks for the missed rows alone and adds what comes back, once', async () => {
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('annual_turnover_avg', QUOTE_2_2)] }),
      answer({
        requirements: [
          requirementRow('other:financial_solvency', QUOTE_2_3),
          requirementRow('annual_turnover_avg', QUOTE_2_2),
        ],
        extractionConfidence: 0.2,
      }),
    ]);
    const { reading, missed, answered } = await readThenReread(client);
    expect(missed.map((row) => row.number)).toEqual(['2.1', '2.3', '5.2']);
    expect(answered).toBe(true);
    expect(client.calls).toBe(2);
    expect(client.userText(1)).toContain('an extract from a tender document');
    expect(client.userText(1)).toContain('2.3 Financial Solvency |');
    expect(client.userText(1)).not.toContain('2.2 Average Annual Revenues |');
    expect(reading.output.requirements.map((row) => row.key)).toEqual([
      'annual_turnover_avg',
      'other:financial_solvency',
    ]);
    expect(reading.output.duplicatesDropped).toBe(1);
    expect(reading.calls).toHaveLength(2);
    // A fragment's own confidence says nothing of the document.
    expect(reading.output.extractionConfidence).toBe(0.9);
  });

  it('leaves the reading as it was when the second request fails', async () => {
    const client = new ScriptedClaude([
      answer({ requirements: [requirementRow('annual_turnover_avg', QUOTE_2_2)] }),
      new RateLimitError(429, undefined, 'rate limited', new Headers()),
    ]);
    const { reading, answered } = await readThenReread(client);
    expect(answered).toBe(false);
    expect(reading.failure).toBeNull();
    expect(reading.output.requirements).toHaveLength(1);
  });
});
