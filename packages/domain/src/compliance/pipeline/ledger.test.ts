import {
  EMPTY_POSITION_PROFILE,
  type ExpertPositionDraft,
  type ExpressionNode,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { draft } from '../__fixtures__/bids.js';
import { NOTICE_BODY, proposals, scripted } from '../__fixtures__/layers.js';
import { layerResult, type ExtractionDocument, type LayerProposal } from './contract.js';
import { runExtraction } from './run.js';

const usd = (amount: number) => ({ amount, currency: 'USD' });

/** Section III of the same tender: the turnover again, now with its joint-venture rule. */
const SECTION_III: ExtractionDocument = {
  id: 'doc-tor',
  kind: 'tor',
  url: 'https://example.org/tor.pdf',
  text:
    'Section III. Qualification Criteria. Minimum average annual turnover of USD 28,000,000 ' +
    'for all parties of a joint venture combined. ' +
    'The Bidder shall have three (3) contracts in roads and two (2) contracts in bridges. ' +
    'Filler describing the works. '.repeat(10),
};

const jvTurnover = draft({
  key: 'annual_turnover_avg',
  appliesTo: 'jv_combined',
  expression: { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: usd(28_000_000) },
  evidenceQuote:
    'Minimum average annual turnover of USD 28,000,000 for all parties of a joint venture combined.',
});

const fromDocument = (
  ...drafts: ReturnType<typeof draft>[]
): LayerProposal<ReturnType<typeof draft>>[] =>
  drafts.map((item) => ({ draft: item, sourceDocumentId: SECTION_III.id }));

describe('a document against the rules', () => {
  it('is still asked for what the rules read, and its reading replaces theirs', async () => {
    const l3 = scripted(layerResult({ requirements: fromDocument(jvTurnover) }));
    const outcome = await runExtraction({
      layers: ['L1', 'L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L3: l3.run },
    });
    expect(l3.calls[0]?.excludeKeys.has('annual_turnover_avg')).toBe(false);
    const turnover = outcome.requirements.filter(
      (item) => item.draft.key === 'annual_turnover_avg',
    );
    expect(turnover.map((item) => [item.layer, item.draft.appliesTo])).toEqual([
      ['L3', 'jv_combined'],
    ]);
    expect(outcome.superseded).toBe(1);
  });

  it('keeps the rule reading when the document reading does not verify', async () => {
    const invented = { ...jvTurnover, evidenceQuote: 'Turnover of USD 28,000,000 per member.' };
    const outcome = await runExtraction({
      layers: ['L1', 'L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L3: scripted(layerResult({ requirements: fromDocument(invented) })).run },
    });
    const layers = outcome.requirements
      .filter((item) => item.draft.key === 'annual_turnover_avg')
      .map((item) => [item.layer, item.grounding]);
    expect(layers).toEqual([
      ['L1', 'verified'],
      ['L3', 'not_found'],
    ]);
  });

  it('keeps binding the notice layer: L2 is not paid for what the rules read', async () => {
    const l2 = scripted(layerResult());
    await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: l2.run },
    });
    expect(l2.calls[0]?.excludeKeys.has('annual_turnover_avg')).toBe(true);
  });

  it('lets a document be asked again for a key an earlier pass read by rule', async () => {
    const l3 = scripted(layerResult());
    await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      ruleSeedKeys: ['annual_turnover_avg'],
      seedKeys: ['bid_security'],
      runners: { L3: l3.run },
    });
    expect([...(l3.calls[0]?.excludeKeys ?? [])]).toEqual(['bid_security']);
  });
});

describe('numbers in the quote', () => {
  it('withholds a model reading whose threshold its quote does not state, and asks again', async () => {
    const drifted = draft({
      key: 'liquid_assets',
      expression: { kind: 'scalar', key: 'liquid_assets', op: '>=', value: usd(38_000_000) },
      evidenceQuote: 'Minimum average annual turnover of USD 28,000,000.00',
    });
    const l3 = scripted(layerResult());
    const outcome = await runExtraction({
      layers: ['L2', 'L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L2: scripted(layerResult({ requirements: proposals(drifted) })).run, L3: l3.run },
    });
    const row = outcome.requirements.find((item) => item.draft.key === 'liquid_assets');
    expect([row?.grounding, row?.ungroundedNumbers]).toEqual(['value_mismatch', [38_000_000]]);
    expect(l3.calls[0]?.excludeKeys.has('liquid_assets')).toBe(false);
  });
});

describe('several criteria under one key', () => {
  const contracts = (value: number, quote: string) =>
    draft({
      key: 'similar_contracts_count',
      expression: { kind: 'count', entity: 'contracts', op: '>=', value } satisfies ExpressionNode,
      evidenceQuote: quote,
    });

  it('keeps each criterion one layer reads, and one row per criterion', async () => {
    const quote =
      'The Bidder shall have three (3) contracts in roads and two (2) contracts in bridges.';
    const l3 = scripted(
      layerResult({
        requirements: fromDocument(contracts(3, quote), contracts(2, quote), contracts(2, quote)),
      }),
    );
    const outcome = await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L3: l3.run },
    });
    const values = outcome.requirements.map((item) =>
      item.draft.expression.kind === 'count' ? item.draft.expression.value : null,
    );
    expect(values).toEqual([3, 2]);
    expect(outcome.superseded).toBe(1);
  });

  it('flags a tree naming what no profile field holds', async () => {
    const siteVisit = draft({
      key: 'other:site_visit',
      expression: { kind: 'scalar', key: 'site_visit_attended', op: '==', value: true },
      evidenceQuote: 'Filler describing the works.',
    });
    const outcome = await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L3: scripted(layerResult({ requirements: fromDocument(siteVisit) })).run },
    });
    expect(outcome.requirements[0]?.offVocabulary).toEqual(['site_visit_attended']);
  });
});

describe('a position read from a flattened table', () => {
  /** A staffing row as the text layer hands it over: a neighbouring cell's "дней" inside it. */
  const STAFFING: ExtractionDocument = {
    id: 'doc-staff',
    kind: 'tor',
    url: 'https://example.org/staff.pdf',
    text:
      'Высшее техническое образование\n35 рабочих\n16 Инженер сметчик 1 (экономика в строительстве), стаж\n' +
      'дней\nработы не менее 10 лет.\nИтого 596 дней. ' +
      'Filler describing the works. '.repeat(10),
  };
  const position = (title: string, evidenceQuote: string): LayerProposal<ExpertPositionDraft> => ({
    draft: {
      title,
      roleSlug: null,
      count: 1,
      isMandatory: true,
      minimumQualifications: null,
      personMonths: null,
      assessment: null,
      ...EMPTY_POSITION_PROFILE,
      evidenceQuote,
    },
    sourceDocumentId: STAFFING.id,
  });

  it('is kept under the part of its quote the document holds, and counted', async () => {
    const skipped =
      'Высшее техническое образование 35 рабочих 16 Инженер сметчик 1 (экономика в строительстве), стаж работы не менее 10 лет.';
    const experts = [
      position('Инженер сметчик', skipped),
      position('Геодезист', '6 Геодезист 1 топографии, стаж работы не менее 5 лет.'),
    ];
    const outcome = await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [STAFFING],
      runners: { L3: scripted(layerResult({ experts })).run },
    });
    expect(outcome.experts.map((item) => item.grounding)).toEqual(['verified', 'not_found']);
    expect(outcome.experts[0]?.draft.evidenceQuote).toBe(
      'Высшее техническое образование 35 рабочих 16 Инженер сметчик 1 (экономика в строительстве), стаж',
    );
    expect(outcome.requoted).toBe(1);
  });
});
