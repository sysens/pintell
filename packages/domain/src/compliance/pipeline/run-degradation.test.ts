import { describe, expect, it } from 'vitest';

import { draft } from '../__fixtures__/bids.js';
import { NOTICE_BODY, proposals, scripted } from '../__fixtures__/layers.js';
import { layerResult, mergeLayerResults, type ExtractionDocument } from './contract.js';
import { runExtraction } from './run.js';

const EXPERTS_TREE = { kind: 'count', entity: 'experts', op: '>=', value: 3 } as const;

const SECTION_III: ExtractionDocument = {
  id: 'doc-bidding',
  kind: 'bidding',
  url: 'https://example.org/section-iii.pdf',
  text:
    'Section III. Evaluation and Qualification Criteria. ' +
    'The Bidder shall have a minimum of three (3) key experts. ' +
    'Filler describing the works. '.repeat(20),
};

const expertsDraft = (quote: string) =>
  draft({ key: 'key_experts', expression: EXPERTS_TREE, evidenceQuote: quote });

describe('degradation', () => {
  it("keeps the earlier layers' work when a layer reports an error", async () => {
    const l2 = scripted(layerResult({ error: 'no API key configured' }));
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: l2.run },
    });
    expect(outcome.status).toBe('degraded');
    expect(outcome.error).toContain('no API key configured');
    expect(outcome.requirements).toHaveLength(2);
  });

  it('records a layer that throws instead of propagating it', async () => {
    const l2 = scripted(new TypeError('connection reset'));
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: NOTICE_BODY,
      runners: { L2: l2.run },
    });
    expect(outcome.status).toBe('degraded');
    expect(outcome.problems).toEqual(['L2: TypeError: connection reset']);
    expect(outcome.requirements).toHaveLength(2);
  });

  it('records a layer that is not deployed, and labels the run with what actually ran', async () => {
    const outcome = await runExtraction({ layers: ['L1', 'L2'], noticeBody: NOTICE_BODY });
    expect(outcome.layerLabel).toBe('L1');
    expect(outcome.error).toContain('not available');
    expect(outcome.requirements).toHaveLength(2);
  });

  it('fails a pass where nothing could run, labelled with what was asked for', async () => {
    const outcome = await runExtraction({ layers: ['L3'], noticeBody: NOTICE_BODY });
    expect([outcome.status, outcome.layerLabel, outcome.requirements.length]).toEqual([
      'failed',
      'L3',
      0,
    ]);
  });

  it('fails only when nothing was extracted and something went wrong', async () => {
    const quiet = '<p>Expressions of interest are invited.</p>';
    const failing = scripted(layerResult({ error: 'timeout' }));
    const outcome = await runExtraction({
      layers: ['L1', 'L2'],
      noticeBody: quiet,
      runners: { L2: failing.run },
    });
    expect(outcome.status).toBe('failed');
  });
});

describe('L3 over documents', () => {
  it('grounds a quote against the document it came from', async () => {
    const l3 = scripted(
      layerResult({
        requirements: proposals(
          expertsDraft('The Bidder shall have a minimum of three (3) key experts.'),
        ),
      }),
    );
    const outcome = await runExtraction({
      layers: ['L1', 'L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L3: l3.run },
    });
    const row = outcome.requirements.find((item) => item.draft.key === 'key_experts');
    expect([row?.grounding, row?.sourceDocumentId, row?.layer]).toEqual([
      'verified',
      'doc-bidding',
      'L3',
    ]);
    expect(l3.calls[0]?.document?.id).toBe('doc-bidding');
  });

  it('withholds a quote found in neither the document nor the notice', async () => {
    const l3 = scripted(
      layerResult({
        requirements: proposals(expertsDraft('The Bidder shall employ at least eight engineers.')),
      }),
    );
    const outcome = await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L3: l3.run },
    });
    expect(outcome.requirements[0]?.grounding).toBe('not_found');
  });

  it('grounds against the notice when a layer cites a document this pass does not hold', async () => {
    const cited = {
      draft: expertsDraft('completed within past three years (2023-2025), divided by three'),
      sourceDocumentId: 'elsewhere',
    };
    const l3 = scripted(layerResult({ requirements: [cited] }));
    const outcome = await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [SECTION_III],
      runners: { L3: l3.run },
    });
    expect([outcome.requirements[0]?.grounding, outcome.requirements[0]?.sourceDocumentId]).toEqual(
      ['verified', null],
    );
  });

  it('records an empty pass when the notice has nothing readable', async () => {
    const l3 = scripted();
    const outcome = await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      runners: { L3: l3.run },
    });
    expect([outcome.status, outcome.layerLabel, l3.calls.length]).toEqual(['ok', 'L3', 0]);
    expect(outcome.layers[0]?.notes).toEqual({ documents_read: 0 });
  });

  it('reads the most relevant documents first, at most three, each told what the last established', async () => {
    const doc = (id: string, kind: ExtractionDocument['kind']): ExtractionDocument => ({
      id,
      kind,
      url: `https://example.org/${id}`,
      text: 'The Bidder shall have a minimum of three (3) key experts.',
    });
    const l3 = scripted(
      layerResult({
        requirements: proposals(
          expertsDraft('The Bidder shall have a minimum of three (3) key experts.'),
        ),
      }),
    );
    await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [
        doc('other', 'other'),
        doc('esrs', 'esrs'),
        doc('tor', 'tor'),
        doc('project', 'project_doc'),
      ],
      runners: { L3: l3.run },
    });
    expect(l3.calls.map((call) => call.document?.id)).toEqual(['tor', 'project', 'other']);
    expect(l3.calls.map((call) => call.excludeKeys.has('key_experts'))).toEqual([
      false,
      true,
      true,
    ]);
  });

  it('reads the qualification criteria besides the three, and no other fourth', async () => {
    const doc = (id: string, kind: ExtractionDocument['kind'], qualificationCriteria = false) => ({
      id,
      kind,
      url: `https://example.org/${id}`,
      text: 'The Bidder shall have a minimum of three (3) key experts.',
      qualificationCriteria,
    });
    const l3 = scripted(layerResult({}));
    await runExtraction({
      layers: ['L3'],
      noticeBody: NOTICE_BODY,
      documents: [
        doc('annex-a', 'tor'),
        doc('annex-b', 'tor'),
        doc('annex-c', 'tor'),
        doc('annex-d', 'tor'),
        doc('criteria', 'rfp_section', true),
      ],
      runners: { L3: l3.run },
    });
    expect(l3.calls.map((call) => call.document?.id).sort()).toEqual([
      'annex-a',
      'annex-b',
      'annex-c',
      'criteria',
    ]);
  });
});

describe('mergeLayerResults', () => {
  it('adds costs, keeps the first error and the first model, and adds numeric notes', () => {
    const first = layerResult({
      error: 'first failure',
      notes: { chunks: 2 },
      usage: {
        model: 'haiku',
        promptVersion: null,
        inputTokens: 10,
        outputTokens: 1,
        costMicroUsd: 5,
        durationMs: null,
      },
    });
    const second = layerResult({
      error: 'second failure',
      notes: { chunks: 3, dropped: 1 },
      usage: {
        model: 'sonnet',
        promptVersion: 'l3-v2',
        inputTokens: 20,
        outputTokens: 2,
        costMicroUsd: 7,
        durationMs: 40,
      },
    });
    expect(mergeLayerResults(first, second)).toMatchObject({
      error: 'first failure',
      notes: { chunks: 5, dropped: 1 },
      usage: {
        model: 'haiku',
        promptVersion: 'l3-v2',
        inputTokens: 30,
        outputTokens: 3,
        costMicroUsd: 12,
        durationMs: 40,
      },
    });
  });
});
