import { describe, expect, it } from 'vitest';

import { testContext } from '../../testing/fakes.js';
import { answer, EXPERIENCE_QUOTE, requirementRow, ScriptedClaude } from './__fixtures__/claude.js';
import { NOTICE_JOB, setupNoticeHandler } from './__fixtures__/notice-handler.js';
import type { CheckTarget, QuoteChecks, ScanQuoteCheck } from './scan-quote-check.js';

const context = testContext({ queue: 'extract', name: 'extract-notice' });
const SCAN = '0190c5a4-0000-7000-8000-0000000000d1';
const TEXT_LAYER = '0190c5a4-0000-7000-8000-0000000000d2';
const L3_JOB = { ...NOTICE_JOB, layers: ['L3' as const], reason: 'new_document' as const };

/** Answers for the transcribed scan only, as `ScanQuoteCheck` does; records who it charged. */
class ScriptedCheck implements Pick<ScanQuoteCheck, 'check'> {
  readonly targets: CheckTarget[] = [];

  constructor(private readonly reply: QuoteChecks | Error) {}

  check(target: CheckTarget, quotes: readonly string[]): Promise<QuoteChecks | null> {
    this.targets.push(target);
    if (target.documentId !== SCAN) {
      return Promise.resolve(null);
    }
    if (this.reply instanceof Error) {
      return Promise.reject(this.reply);
    }
    // Every quote of the scan confirmed, at the reply's cost.
    return Promise.resolve({ ...this.reply, checks: quotes.map(() => 'confirmed' as const) });
  }
}

const CONFIRMED: QuoteChecks = {
  checks: [],
  pagesRead: 1,
  inputTokens: 1800,
  outputTokens: 400,
  costUsd: 0.008,
};

/** OP-1 links a transcribed scan and a text-layer document that both state the experience. */
function setup(check: ScriptedCheck) {
  const text = `${EXPERIENCE_QUOTE} `.repeat(6);
  const claude = new ScriptedClaude(
    answer({ requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)] }),
    answer({ requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)] }),
  );
  const handler = setupNoticeHandler({}, claude, check);
  handler.store.documents.set(
    'OP-1',
    [SCAN, TEXT_LAYER].map((id) => ({
      id,
      kind: 'tor' as const,
      url: `https://example.test/${id}.pdf`,
      status: 'fetched' as const,
      textChars: text.length,
      fetchedAt: new Date('2026-09-24T07:00:00.000Z'),
      linkedAt: new Date('2026-09-24T07:00:00.000Z'),
      text,
    })),
  );
  return handler;
}

describe('the second reading in a public notice pass', () => {
  it("marks the shown quotes of a transcribed scan, charged to the pass's own hold", async () => {
    const check = new ScriptedCheck(CONFIRMED);
    const { handler, store } = setup(check);
    await expect(handler.handle(L3_JOB, context)).resolves.toMatchObject({ status: 'ok' });
    const write = store.runs[0]?.write;
    const marks = write?.rows.requirements.map((row) => [row.sourceDocumentId, row.scanCheck]);
    expect(marks).toContainEqual([SCAN, 'confirmed']);
    expect(
      marks?.filter(([source]) => source !== SCAN).every(([, mark]) => mark === undefined),
    ).toBe(true);
    expect(write?.run.stats).toMatchObject({
      scanCheck: { pagesRead: 1, confirmed: 1, differs: 0, unchecked: 0, costUsd: 0.008 },
    });
    // Public money: the hold the run drops when it books its cost, never an organization's quota.
    for (const target of check.targets) {
      expect('spend' in target && target.spend).toBeTruthy();
      expect('organizationId' in target).toBe(false);
    }
  });

  it('stores the reading as it is when the check breaks', async () => {
    const check = new ScriptedCheck(new Error('the bucket is down'));
    const { handler, store, reporter } = setup(check);
    await expect(handler.handle(L3_JOB, context)).resolves.toMatchObject({ status: 'ok' });
    const rows = store.runs[0]?.write?.rows.requirements ?? [];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.scanCheck === undefined)).toBe(true);
    expect(store.runs[0]?.write?.run.stats).not.toHaveProperty('scanCheck');
    expect(reporter.errors.map((entry) => entry.tags)).toEqual([
      { check: 'scan-quote', noticeId: 'OP-1' },
    ]);
  });
});
