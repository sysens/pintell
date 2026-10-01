import type { ClaudeClient } from '@pintell/ai';
import { classifyCategory } from '@pintell/domain/tenders';
import type { JobPayload } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import {
  FixedClock,
  RecordingCacheTags,
  RecordingJobProducer,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import type { CategoryColumns } from '../shared/category-block.js';
import {
  type ClassifiableNotice,
  type ClassifySelection,
  ClassifyStore,
} from './classify-store.js';
import { ClassifyHandler, rulesDecision } from './classify.handler.js';

function notice(overrides: Partial<ClassifiableNotice> = {}): ClassifiableNotice {
  return {
    id: 'OP-1',
    noticeType: 'Request for Expression of Interest',
    title: 'Consulting services for road supervision',
    projectName: 'Regional Roads Project',
    country: 'Uzbekistan',
    procurementGroup: 'CS',
    procurementMethodCode: 'QCBS',
    procurementMethodName: 'Quality And Cost-Based Selection',
    bodyHtml: '<p>Consulting firms are invited to express interest.</p>',
    category: 'unknown',
    categorySource: null,
    categoryConfidence: null,
    inFocusFeed: true,
    ...overrides,
  };
}

class MemoryClassify extends ClassifyStore {
  readonly selections: ClassifySelection[] = [];
  readonly saved: { id: string; columns: CategoryColumns }[] = [];
  readonly stamped: string[] = [];

  constructor(private readonly rows: ClassifiableNotice[]) {
    super();
  }

  select(selection: ClassifySelection): Promise<ClassifiableNotice[]> {
    this.selections.push(selection);
    return Promise.resolve(this.rows);
  }

  byIds(): Promise<ClassifiableNotice[]> {
    return Promise.resolve(this.rows);
  }

  save(id: string, columns: CategoryColumns): Promise<boolean> {
    this.saved.push({ id, columns });
    return Promise.resolve(true);
  }

  stampClassification(ids: readonly string[]): Promise<number> {
    this.stamped.push(...ids);
    return Promise.resolve(ids.length);
  }
}

/** A Claude client that must never be called: the paid path is off in these tests. */
const forbiddenClaude: ClaudeClient = {
  send: () => Promise.reject(new Error('the model must not be called')),
};

const now = new Date('2026-09-24T08:00:00.000Z');

describe('rulesDecision', () => {
  const guess = (row: ClassifiableNotice) =>
    classifyCategory({
      description: row.title,
      projectName: row.projectName,
      noticeText: '',
      procurementMethodCode: row.procurementMethodCode,
      procurementGroup: row.procurementGroup,
    });

  it('never touches a manual, AI or agent label', () => {
    for (const categorySource of ['manual', 'ai', 'agent'] as const) {
      const row = notice({ category: 'supply', categorySource, categoryConfidence: 1 });
      expect(rulesDecision(row, guess(row))).toBeNull();
    }
  });

  it('writes nothing when the rules would store the same answer again', () => {
    const row = notice();
    const first = guess(row);
    const stored = notice({
      category: first.category,
      categorySource: 'rules',
      categoryConfidence: first.confidence,
    });
    expect(rulesDecision(stored, first)).toBeNull();
    expect(rulesDecision(row, first)?.category).toBe('consulting');
  });

  it('stamps a never-decided row the rules still cannot place, and never regresses a decided one', () => {
    const silent = notice({
      title: 'Notice',
      projectName: null,
      procurementGroup: null,
      procurementMethodCode: null,
    });
    expect(rulesDecision(silent, guess(silent))).toMatchObject({
      category: 'unknown',
      source: null,
    });
    const decided = notice({
      ...silent,
      category: 'construction',
      categorySource: 'rules',
      categoryConfidence: 0.8,
    });
    expect(rulesDecision(decided, guess(silent))).toBeNull();
  });
});

const SILENT = {
  title: 'Notice',
  projectName: null,
  procurementGroup: null,
  procurementMethodCode: null,
  procurementMethodName: null,
  bodyHtml: null,
} as const;

function payload(overrides: Partial<JobPayload<'classify'>> = {}): JobPayload<'classify'> {
  return { limit: 40, scope: 'pending', rulesOnly: false, continueUntilDone: false, ...overrides };
}

function setup(
  rows: ClassifiableNotice[],
  options: { aiClassify?: boolean; claude?: ClaudeClient | null } = {},
) {
  const store = new MemoryClassify(rows);
  const cache = new RecordingCacheTags();
  const jobs = new RecordingJobProducer();
  const handler = new ClassifyHandler(
    store,
    cache,
    new FixedClock(now),
    jobs,
    testSettings({ aiClassify: options.aiClassify ?? false }),
    options.claude === undefined ? forbiddenClaude : options.claude,
  );
  return { store, cache, jobs, handler };
}

describe('ClassifyHandler', () => {
  it('classifies by rules with the model switched off, and asks only for never-classified rows', async () => {
    const { store, cache, handler } = setup([notice()]);
    const result = await handler.handle(
      payload(),
      testContext({ queue: 'enrich', name: 'classify' }),
    );
    expect(store.selections[0]).toMatchObject({ limit: 40, aiEnabled: false, keyset: false });
    expect(store.saved[0]?.columns).toMatchObject({
      category: 'consulting',
      categorySource: 'rules',
      consultingAudience: 'firm',
    });
    expect(result).toMatchObject({ examined: 1, rules: 1, ai: 0, costUsd: 0, chunksStamped: 1 });
    expect(cache.bumped).toEqual(['tenders']);
    expect(store.stamped).toEqual(['OP-1']);
  });

  it('leaves protected rows untouched even when an operator names them', async () => {
    const { store, handler } = setup(
      [notice({ category: 'supply', categorySource: 'manual', categoryConfidence: 1 })],
      { aiClassify: true },
    );
    const result = await handler.handle(payload({ noticeIds: ['OP-1'] }), testContext());
    expect(result).toMatchObject({ scope: 'selected', protected: 1, ai: 0 });
    expect(store.saved).toEqual([]);
    expect(store.stamped).toEqual([]);
  });

  it('keeps the model off without a key even when AI_CLASSIFY_ENABLED is on', async () => {
    const { store, handler } = setup([notice()], { aiClassify: true, claude: null });
    await handler.handle(payload(), testContext());
    expect(store.selections[0]?.aiEnabled).toBe(false);
    expect(store.saved[0]?.columns.categorySource).toBe('rules');
  });

  it('asks the model about the focus feed only, never about the rest of the mirror', async () => {
    const outside = setup([notice({ ...SILENT, inFocusFeed: false })], { aiClassify: true });
    const kept = await outside.handler.handle(payload({ scope: 'archive' }), testContext());
    expect(kept).toMatchObject({ ai: 0, ai_failed: 0 });

    // The forbidden client throws: the rejection proves the model was asked.
    const inside = setup([notice({ ...SILENT, inFocusFeed: true })], { aiClassify: true });
    await expect(inside.handler.handle(payload(), testContext())).rejects.toThrow(
      'the model must not be called',
    );
  });

  it('reclassifies by rules alone and walks the mirror in id-ordered batches', async () => {
    const rows = [notice({ id: 'OP-1' }), notice({ id: 'OP-2', ...SILENT })];
    const { store, jobs, handler } = setup(rows, { aiClassify: true });
    const result = await handler.handle(
      payload({ scope: 'reclassify', limit: 2, continueUntilDone: true }),
      testContext({ requestId: 'req-9' }),
    );
    expect(store.selections[0]).toMatchObject({
      scope: 'reclassify',
      aiEnabled: false,
      keyset: true,
      afterId: null,
    });
    expect(result).toMatchObject({ continued: true, lastId: 'OP-2', ai: 0 });
    expect(jobs.calls[0]).toMatchObject({
      name: 'classify',
      inputs: [
        {
          scope: 'reclassify',
          limit: 2,
          rulesOnly: false,
          continueUntilDone: true,
          afterId: 'OP-2',
        },
      ],
      options: { requestId: 'req-9' },
    });
  });

  it('stops the chain on a short batch and on a rules-only request never calls the model', async () => {
    const { store, jobs, handler } = setup([notice({ ...SILENT })], { aiClassify: true });
    const result = await handler.handle(
      payload({ rulesOnly: true, continueUntilDone: true }),
      testContext(),
    );
    expect(store.selections[0]?.aiEnabled).toBe(false);
    expect(result).toMatchObject({ continued: false, ai_failed: 0 });
    expect(jobs.calls).toEqual([]);
  });
});
