import { EMPTY_POSITION_PROFILE } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { draft } from '../__fixtures__/bids.js';
import { NOTICE_BODY, proposals, scripted } from '../__fixtures__/layers.js';
import { layerResult } from './contract.js';
import { defaultLayers, layerLabel, normaliseLayers } from './layers.js';
import { runExtraction } from './run.js';

const EXPERTS_TREE = { kind: 'count', entity: 'experts', op: '>=', value: 3 } as const;

function keys(outcome: Awaited<ReturnType<typeof runExtraction>>): string[] {
  return outcome.requirements.map((item) => item.draft.key).sort();
}

describe('layer sets', () => {
  it('orders a requested set cheapest first', () => {
    expect(normaliseLayers('L2,L1')).toEqual({ ok: true, layers: ['L1', 'L2'] });
    expect(normaliseLayers(['l3', ' L1 '])).toEqual({ ok: true, layers: ['L1', 'L3'] });
    expect(layerLabel(['L3', 'L1'])).toBe('L1,L3');
  });

  it('refuses an unknown layer rather than ignoring it', () => {
    expect(normaliseLayers('L1,L9,nope')).toEqual({ ok: false, unknown: ['L9', 'NOPE'] });
  });

  it('asks only for the free layer without a model key', () => {
    expect(defaultLayers(false)).toEqual(['L1']);
    expect(defaultLayers(true)).toEqual(['L1', 'L2', 'L3']);
  });
});

describe('L1 alone', () => {
  it('stores what the rules read, every quote verified', async () => {
    const outcome = await runExtraction({ layers: ['L1'], noticeBody: NOTICE_BODY });
    expect([outcome.status, outcome.layerLabel, outcome.error]).toEqual(['ok', 'L1', null]);
    expect(keys(outcome)).toEqual(['annual_turnover_avg', 'bid_security']);
    expect(
      outcome.requirements.every((item) => item.grounding === 'verified' && item.layer === 'L1'),
    ).toBe(true);
  });

  it('records no model and no cost — an answer with no API key at all', async () => {
    const outcome = await runExtraction({ layers: ['L1'], noticeBody: NOTICE_BODY });
    expect(outcome.models).toEqual([]);
    expect(outcome.layers[0]?.usage).toMatchObject({ costMicroUsd: 0, inputTokens: 0 });
    expect(outcome.layers[0]?.notes).toEqual({ rules_matched: 2 });
  });

  it('completes a notice stating no criteria rather than failing it', async () => {
    const outcome = await runExtraction({
      layers: ['L1'],
      noticeBody: '<p>Expressions of interest are invited.</p>',
    });
    expect([outcome.status, outcome.error, outcome.requirements.length]).toEqual(['ok', null, 0]);
  });

  it('skips keys a previous phase established', async () => {
    const outcome = await runExtraction({
      layers: ['L1'],
      noticeBody: NOTICE_BODY,
      seedKeys: ['bid_security'],
    });
    expect(keys(outcome)).toEqual(['annual_turnover_avg']);
  });
});

describe('layering', () => {
  it('asks a deeper layer only for what is still missing', async () => {
    const l2 = scripted(layerResult());
    await runExtraction({ layers: ['L1', 'L2'], noticeBody: NOTICE_BODY, runners: { L2: l2.run } });
    expect(l2.calls).toHaveLength(1);
    expect(l2.calls[0]?.excludeKeys).toEqual(new Set(['annual_turnover_avg', 'bid_security']));
    expect(l2.calls[0]?.document).toBeNull();
  });

  it('keeps the earlier, rule-read answer when a later layer restates a key', async () => {
    const restated = draft({
      expression: { kind: 'scalar', key: 'annual_turnover_avg', op: '>=', value: 999 },
      evidenceQuote: 'Minimum average annual turnover',
    });
    const l2 = scripted(layerResult({ requirements: proposals(restated) }));
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: l2.run },
    });
    const turnover = outcome.requirements.filter(
      (item) => item.draft.key === 'annual_turnover_avg',
    );
    expect(turnover.map((item) => item.layer)).toEqual(['L1']);
    expect(outcome.superseded).toBe(1);
    expect(outcome.layerLabel).toBe('L1,L2');
  });

  it('fills the gaps a deeper layer was asked about, grounded against the notice', async () => {
    const experts = draft({
      key: 'key_experts',
      expression: EXPERTS_TREE,
      evidenceQuote: 'within past three years (2023-2025), divided by three',
    });
    const l2 = scripted(
      layerResult({
        requirements: proposals(experts),
        usage: { ...layerResult().usage, model: 'claude-haiku-4-5' },
      }),
    );
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: l2.run },
    });
    const row = outcome.requirements.find((item) => item.draft.key === 'key_experts');
    expect([row?.layer, row?.grounding, row?.sourceDocumentId]).toEqual(['L2', 'verified', null]);
    expect(outcome.models).toEqual(['claude-haiku-4-5']);
  });

  it('records the spend each layer reported, and times layers that did not time themselves', async () => {
    const usage = {
      model: 'claude-haiku-4-5',
      promptVersion: 'l2-v3',
      inputTokens: 4200,
      outputTokens: 380,
      costMicroUsd: 1240,
      durationMs: 1500,
    };
    let now = 0;
    const clock = (): number => (now += 7);
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: scripted(layerResult({ usage })).run },
      clock,
    });
    expect(outcome.layers.map((report) => report.layer)).toEqual(['L1', 'L2']);
    expect(outcome.layers[1]?.usage).toEqual(usage);
    expect(outcome.layers[0]?.usage.durationMs).toBe(7);
    expect(outcome.promptVersions).toEqual(['l2-v3']);
  });
});

describe('the boundary', () => {
  it('drops and counts a tree the engine cannot evaluate', async () => {
    const broken = [
      // @ts-expect-error -- "≥" is not a comparator; models write it anyway
      draft({ key: 'other:broken', expression: { kind: 'scalar', key: 'x', op: '≥', value: 1 } }),
      draft({ key: 'other:also_broken', expression: { kind: 'all', children: [] } }),
    ];
    const l2 = scripted(layerResult({ requirements: proposals(...broken) }));
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: l2.run },
    });
    expect(outcome.rejections.map((rejection) => [rejection.layer, rejection.key])).toEqual([
      ['L2', 'other:broken'],
      ['L2', 'other:also_broken'],
    ]);
    expect(keys(outcome)).toEqual(['annual_turnover_avg', 'bid_security']);
  });

  it('treats a key too long for the vocabulary as malformed rather than truncating it', async () => {
    const long = draft({ key: `other:${'x'.repeat(200)}`, expression: EXPERTS_TREE });
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: scripted(layerResult({ requirements: proposals(long) })).run },
    });
    expect(outcome.rejections).toHaveLength(1);
  });

  it('stores an ungrounded requirement as not_found and asks the next layer for it again', async () => {
    const invented = draft({
      key: 'liquid_assets',
      expression: { kind: 'scalar', key: 'liquid_assets', op: '>=', value: 5_600_000 },
      evidenceQuote: 'bidders need about 5.6 million in liquid assets',
    });
    const l3 = scripted(layerResult());
    const outcome = await runExtraction({
      layers: ['L1', 'L2', 'L3'],
      noticeBody: NOTICE_BODY,
      documents: [
        {
          id: 'doc-1',
          kind: 'tor',
          url: 'https://example.org/tor.pdf',
          text: 'Terms of Reference.',
        },
      ],
      runners: { L2: scripted(layerResult({ requirements: proposals(invented) })).run, L3: l3.run },
    });
    expect(outcome.requirements.find((item) => item.draft.key === 'liquid_assets')?.grounding).toBe(
      'not_found',
    );
    expect(l3.calls[0]?.excludeKeys.has('liquid_assets')).toBe(false);
  });

  it('validates and grounds expert positions read in the same pass', async () => {
    const position = {
      title: 'Team Leader',
      roleSlug: null,
      count: 1,
      isMandatory: true,
      minimumQualifications: null,
      personMonths: null,
      assessment: null,
      ...EMPTY_POSITION_PROFILE,
    };
    const l2 = scripted(
      layerResult({
        experts: [
          {
            draft: { ...position, evidenceQuote: 'All Bids must be accompanied' },
            sourceDocumentId: null,
          },
          {
            draft: { ...position, evidenceQuote: 'A Team Leader with 15 years' },
            sourceDocumentId: null,
          },
          { draft: { ...position, count: 0, evidenceQuote: 'All Bids' }, sourceDocumentId: null },
        ],
      }),
    );
    const outcome = await runExtraction({
      layers: ['L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: l2.run },
    });
    expect(outcome.experts.map((item) => item.grounding)).toEqual(['verified', 'not_found']);
    expect(outcome.rejections.map((rejection) => rejection.kind)).toEqual(['expert']);
  });
});
