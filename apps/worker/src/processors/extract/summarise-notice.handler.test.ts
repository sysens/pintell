import { RequirementExtractor } from '@pintell/ai/extraction';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext, testSettings } from '../../testing/fakes.js';
import {
  answer,
  askedOf,
  emptyReply,
  EXPERIENCE_QUOTE,
  NOTICE_BODY,
  requirementRow,
  ScriptedClaude,
  SUMMARY,
  userText,
} from './__fixtures__/claude.js';
import { MemoryExtractionStore } from './__fixtures__/memory-extraction-store.js';
import { SpendGuard } from './spend-cap.js';
import { SummariseNoticeHandler } from './summarise-notice.handler.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'summarise-notice' });

function setup(
  claude: ScriptedClaude | null,
  extraction = true,
  body: string | null = NOTICE_BODY,
) {
  const store = new MemoryExtractionStore();
  store.notices.set('OP-1', {
    id: 'OP-1',
    noticeType: 'Invitation for Bids',
    noticeDate: '2026-09-01',
    bodyHtml: body,
    deadlineAt: null,
  });
  store.keys.push({
    noticeId: 'OP-1',
    owner: null,
    documentId: null,
    key: 'annual_turnover_avg',
    grounding: 'verified',
    layer: 'L1',
  });
  const clock = new FixedClock(now);
  const handler = new SummariseNoticeHandler(
    store,
    clock,
    testSettings({ extraction }),
    claude === null ? null : new RequirementExtractor(claude),
    new SpendGuard(store.ledger, { dailyUsd: 5, monthlyUsd: 50 }, 'claude-opus-5', clock),
  );
  return { store, handler };
}

describe('SummariseNoticeHandler', () => {
  it('is paid work: off without EXTRACTION_ENABLED or a model', async () => {
    await expect(
      setup(new ScriptedClaude(), false).handler.handle({ noticeId: 'OP-1' }, context),
    ).resolves.toEqual({
      skipped: 'extraction_disabled',
    });
    await expect(setup(null).handler.handle({ noticeId: 'OP-1' }, context)).resolves.toEqual({
      skipped: 'no_model',
    });
  });

  it('only summarises a notice that has requirements and no summary yet', async () => {
    const withSummary = setup(new ScriptedClaude());
    withSummary.store.summaries.set('OP-1', {
      scopeSummary: 'x',
      scopeSummaryUz: 'x',
      scopeSummaryRu: 'x',
      extractionConfidence: 1,
      reviewStatus: 'not_required',
    });
    await expect(withSummary.handler.handle({ noticeId: 'OP-1' }, context)).resolves.toEqual({
      skipped: 'has_summary',
    });
    const empty = setup(new ScriptedClaude());
    empty.store.keys = [];
    await expect(empty.handler.handle({ noticeId: 'OP-1' }, context)).resolves.toEqual({
      skipped: 'no_requirements',
    });
  });

  it('keeps only the summary of the Module 1 answer and records the spend', async () => {
    const claude = new ScriptedClaude(
      answer({
        requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)],
        requiredDocuments: [{ evidenceQuote: EXPERIENCE_QUOTE, name: 'Company profile' }],
        scopeSummary: SUMMARY,
        extractionConfidence: 0.55,
      }),
    );
    const { handler, store } = setup(claude);
    const result = await handler.handle({ noticeId: 'OP-1' }, context);
    expect(result).toMatchObject({ status: 'ok', summarised: true, error: null });
    // One request, for the part of the answer that carries the summary: it
    // returns no requirement, so none is asked for and no key is excluded.
    expect(claude.requests).toHaveLength(1);
    expect(askedOf(claude.requests[0])).toContain('scopeSummary');
    expect(askedOf(claude.requests[0])).not.toContain('requirements');
    expect(userText(claude.requests[0])).toContain('Only how the selection is run is wanted');
    expect(userText(claude.requests[0])).not.toContain('annual_turnover_avg');
    expect(store.summaries.get('OP-1')).toEqual({
      scopeSummary: SUMMARY.en,
      scopeSummaryUz: SUMMARY.uz,
      scopeSummaryRu: SUMMARY.ru,
      extractionConfidence: 0.55,
      reviewStatus: 'pending',
    });
    const [run] = store.runs;
    expect(run?.layers).toEqual(['L2']);
    expect(run?.start.purpose).toBe('summary');
    // A summary call never passes for the notice's latest extraction.
    await expect(store.publicRuns('OP-1')).resolves.toEqual([]);
    expect(run?.write?.rows.requirements).toEqual([]);
    expect(run?.write?.run.stats).toMatchObject({ purpose: 'summary', draftsDiscarded: 1 });
    expect(Number(run?.write?.run.costUsd)).toBeGreaterThan(0);
  });

  it('pays for nothing past a spend ceiling', async () => {
    const claude = new ScriptedClaude(answer({ scopeSummary: SUMMARY }));
    const { handler, store } = setup(claude);
    store.ledger.settled = { todayUsd: 5, monthUsd: 5 };
    await expect(handler.handle({ noticeId: 'OP-1' }, context)).resolves.toEqual({
      skipped: 'spend_cap',
      cap: 'daily',
    });
    expect(claude.requests).toEqual([]);
  });

  it('records a failed call without a summary', async () => {
    const { handler, store } = setup(new ScriptedClaude(emptyReply()));
    const result = await handler.handle({ noticeId: 'OP-1' }, context);
    expect(result).toMatchObject({ status: 'failed', summarised: false });
    expect(typeof result.error === 'string' && result.error.startsWith('empty_response: ')).toBe(
      true,
    );
    expect(store.summaries.has('OP-1')).toBe(false);
  });

  it('marks the run failed and rethrows an unexpected exception', async () => {
    const { handler, store } = setup(new ScriptedClaude(new Error('listener broke')));
    await expect(handler.handle({ noticeId: 'OP-1' }, context)).rejects.toThrow('listener broke');
    expect(store.runs[0]).toMatchObject({ status: 'failed', error: 'Error: listener broke' });
  });

  it('has nothing to summarise without a body or a document read whole', async () => {
    const { handler } = setup(new ScriptedClaude(), true, null);
    await expect(handler.handle({ noticeId: 'OP-1' }, context)).resolves.toEqual({
      skipped: 'no_source',
    });
  });
});
