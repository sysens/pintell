import type { ExpressionNode } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { draft } from '../__fixtures__/bids.js';
import { NOTICE_BODY, scripted } from '../__fixtures__/layers.js';
import { type ExtractionDocument, layerResult } from './contract.js';
import { runExtraction } from './run.js';

const LOT_1 =
  'Lot No.1: a minimum of 1 (one) contract, that have been substantially completed each with a value at least of 13,000.00 Euros equivalent, and with the quantity of the goods of at least similar in quantity to the proposed contract.';
const LOT_2 =
  'Lot No.2: a minimum of 1 (one) contract that have been substantially completed, each with a value at least of 10,000.00 Euros equivalent, and with the quantity of the goods of at least similar in quantity to the proposed contract.';
const CELL = `A Participant shall demonstrate experience as a supplier of goods similar to those required under the Contract in: ${LOT_1} ${LOT_2}`;

/** EBRD-46863246's Section IV, row 3.1: both lots in one cell of the table row. */
const SECTION_IV: ExtractionDocument = {
  id: 'doc-section-iv',
  kind: 'tor',
  url: 'https://example.org/section-iv.docx',
  text: [
    'Table 3. Experience',
    'Period: from 01/2023 to tender submission deadline',
    `3.1 Specific Experience | ${CELL} | Must meet requirement | Must meet requirement | N/A | N/A | Form EXP-1`,
    '4.2 Pending Litigations | All pending litigation shall in total not represent more than 30 percent of the net worth | Must meet requirement',
  ].join('\n'),
  qualificationCriteria: true,
};

const lot = (label: string, amount: number): ExpressionNode => ({
  kind: 'count',
  label,
  entity: 'contracts',
  op: '>=',
  value: 1,
  where: [
    { field: 'consulting_value', op: '>=', value: { amount, currency: 'EUR' } },
    { field: 'successfully_completed', op: '==', value: true },
  ],
});

async function read(expression: ExpressionNode, evidenceQuote: string) {
  const row = draft({ key: 'similar_contracts_count', expression, evidenceQuote });
  return runExtraction({
    layers: ['L3'],
    noticeBody: NOTICE_BODY,
    documents: [SECTION_IV],
    runners: {
      L3: scripted(layerResult({ requirements: [{ draft: row, sourceDocumentId: SECTION_IV.id }] }))
        .run,
    },
  });
}

describe('a tree of several parts quoted by one part', () => {
  it('widens the quote to the cell that states every lot (EBRD-46863246)', async () => {
    const outcome = await read(
      { kind: 'any', children: [lot('Lot 1', 13_000), lot('Lot 2', 10_000)] },
      LOT_1,
    );
    const [row] = outcome.requirements;
    expect(row?.grounding).toBe('verified');
    expect(row?.draft.evidenceQuote).toBe(CELL);
    expect(row?.ungroundedNumbers).toEqual([]);
  });

  it('widens a quote that crosses into the row label to the cells it runs over', async () => {
    // The 2026-12-03 re-read after #120 quoted from the row's label cell.
    const outcome = await read(
      { kind: 'any', children: [lot('Lot 1', 13_000), lot('Lot 2', 10_000)] },
      `3.1 Specific Experience | A Participant shall demonstrate experience as a supplier of goods similar to those required under the Contract in: ${LOT_1}`,
    );
    const [row] = outcome.requirements;
    expect(row?.grounding).toBe('verified');
    expect(row?.draft.evidenceQuote).toBe(`3.1 Specific Experience | ${CELL}`);
  });

  it('keeps a quote that states every number as it is', async () => {
    const outcome = await read(
      { kind: 'any', children: [lot('Lot 1', 13_000), lot('Lot 2', 10_000)] },
      CELL,
    );
    expect(outcome.requirements[0]?.draft.evidenceQuote).toBe(CELL);
    expect(outcome.requirements[0]?.grounding).toBe('verified');
  });

  it('still flags a number the cell does not state, under the quote it gave', async () => {
    const outcome = await read(
      { kind: 'any', children: [lot('Lot 1', 13_000), lot('Lot 2', 12_000)] },
      LOT_1,
    );
    const [row] = outcome.requirements;
    expect(row?.grounding).toBe('value_mismatch');
    expect(row?.draft.evidenceQuote).toBe(LOT_1);
    expect(row?.ungroundedNumbers).toEqual([12_000]);
  });

  it('never widens a tree of one part, and never reads another cell of the row', async () => {
    const single = await read(lot('Lot 2', 10_000), LOT_1);
    expect(single.requirements[0]?.grounding).toBe('value_mismatch');
    expect(single.requirements[0]?.draft.evidenceQuote).toBe(LOT_1);
    // 30 is in the next row, not in this row's cell.
    const otherRow = await read(
      { kind: 'any', children: [lot('Lot 1', 13_000), lot('Lot 2', 30)] },
      LOT_1,
    );
    expect(otherRow.requirements[0]?.grounding).toBe('value_mismatch');
  });
});
