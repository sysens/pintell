import { neighboursReportSchema, reindexReportSchema } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { SIMILAR_AWARDS_ALGO_VERSION } from '@pintell/search';
import { describe, expect, it } from 'vitest';

import { RecordingJobProducer, testContext, testSettings } from '../../testing/fakes.js';
import { embedding } from './__fixtures__/index-fakes.js';
import {
  readCursor,
  RecomputeNeighboursHandler,
  ReindexScopeHandler,
} from './index-scope.handler.js';
import {
  IndexScopeStore,
  type NeighbourCandidateQuery,
  type ScopeSelection,
} from './index-scope-store.js';

class MemoryScope extends IndexScopeStore {
  readonly selections: ScopeSelection[] = [];
  readonly documentCursors: (string | null)[] = [];
  readonly neighbourQueries: NeighbourCandidateQuery[] = [];

  constructor(
    private readonly notices: string[],
    private readonly documents: string[],
  ) {
    super();
  }

  countStale(selection: ScopeSelection): Promise<{ notices: number; documents: number }> {
    this.selections.push(selection);
    return Promise.resolve({ notices: this.notices.length, documents: this.documents.length });
  }

  staleNotices(_selection: ScopeSelection, afterId: string | null, limit: number) {
    return Promise.resolve(
      this.notices.filter((id) => afterId === null || id > afterId).slice(0, limit),
    );
  }

  staleDocuments(_selection: ScopeSelection, afterId: string | null, limit: number) {
    this.documentCursors.push(afterId);
    return Promise.resolve(
      this.documents.filter((id) => afterId === null || id > afterId).slice(0, limit),
    );
  }

  neighbourCandidates(query: NeighbourCandidateQuery): Promise<string[]> {
    this.neighbourQueries.push(query);
    return Promise.resolve(
      this.notices
        .filter((id) => query.afterId === null || id > query.afterId)
        .slice(0, query.limit),
    );
  }
}

function reindex(
  overrides: Partial<JobPayload<'reindex-scope'>> = {},
): JobPayload<'reindex-scope'> {
  return {
    kind: 'all',
    focus: false,
    limit: 3,
    dryRun: false,
    continueUntilDone: false,
    ...overrides,
  };
}

function setupReindex(options: { indexing?: boolean; configured?: boolean } = {}) {
  const store = new MemoryScope(['OP1', 'OP2'], ['doc-a', 'doc-b']);
  const jobs = new RecordingJobProducer();
  const handler = new ReindexScopeHandler(
    store,
    jobs,
    embedding(options.configured ?? true),
    testSettings({ indexing: options.indexing ?? true }),
  );
  return { store, jobs, handler };
}

const queuedInputs = (jobs: RecordingJobProducer, name: string) =>
  jobs.calls.filter((call) => call.name === name).flatMap((call) => call.inputs);

describe('ReindexScopeHandler', () => {
  it('counts what a real run would queue on a dry run, queueing nothing', async () => {
    const { jobs, handler } = setupReindex();
    const report = await handler.handle(reindex({ dryRun: true }), testContext());
    expect(reindexReportSchema.parse(report)).toEqual({
      dryRun: true,
      kind: 'all',
      focus: false,
      notices: 2,
      documents: 1,
      pendingNotices: 2,
      pendingDocuments: 2,
      continued: false,
      stoppedEarly: null,
    });
    expect(jobs.calls).toEqual([]);
  });

  it('fills a batch with notices, then documents, and chains the next batch from its cursor', async () => {
    const { store, jobs, handler } = setupReindex();
    const report = await handler.handle(
      reindex({ continueUntilDone: true }),
      testContext({ requestId: 'req-3' }),
    );
    expect(queuedInputs(jobs, 'index-notice')).toEqual([{ noticeId: 'OP1' }, { noticeId: 'OP2' }]);
    expect(queuedInputs(jobs, 'index-document')).toEqual([{ documentId: 'doc-a' }]);
    expect(queuedInputs(jobs, 'reindex-scope')).toEqual([
      { kind: 'all', focus: false, limit: 3, continueUntilDone: true, afterId: 'd:doc-a' },
    ]);
    expect(report).toMatchObject({ notices: 2, documents: 1, continued: true });

    const next = await handler.handle(
      reindex({ continueUntilDone: true, afterId: 'd:doc-a' }),
      testContext(),
    );
    expect(store.documentCursors.at(-1)).toBe('doc-a');
    expect(next).toMatchObject({ notices: 0, documents: 1, continued: false });
  });

  it('bounds a focus walk to the group and refuses without the switch or a key', async () => {
    const focused = setupReindex();
    await focused.handler.handle(reindex({ focus: true, kind: 'notices' }), testContext());
    expect(focused.store.selections[0]?.members).toContain('Kazakhstan');
    expect(queuedInputs(focused.jobs, 'index-document')).toEqual([]);

    const off = setupReindex({ indexing: false });
    expect(await off.handler.handle(reindex(), testContext())).toMatchObject({
      stoppedEarly: 'disabled',
    });
    const keyless = setupReindex({ configured: false });
    expect(await keyless.handler.handle(reindex(), testContext())).toMatchObject({
      stoppedEarly: 'not_configured',
    });
    expect([...off.jobs.calls, ...keyless.jobs.calls]).toEqual([]);
  });

  it('still counts on a dry run with indexing off, naming why a real run would stop', async () => {
    const { jobs, handler } = setupReindex({ indexing: false });
    const report = await handler.handle(reindex({ dryRun: true }), testContext());
    expect(report).toMatchObject({ pendingNotices: 2, notices: 2, stoppedEarly: 'disabled' });
    expect(jobs.calls).toEqual([]);
  });

  it('reads cursors of both phases', () => {
    expect(readCursor('all', undefined)).toEqual({ phase: 'notices', afterId: null });
    expect(readCursor('documents', undefined)).toEqual({ phase: 'documents', afterId: null });
    expect(readCursor('all', 'n:OP9')).toEqual({ phase: 'notices', afterId: 'OP9' });
    expect(readCursor('all', 'd:doc-z')).toEqual({ phase: 'documents', afterId: 'doc-z' });
  });
});

describe('RecomputeNeighboursHandler', () => {
  it('queues neighbours for the focus group and chains full batches', async () => {
    const store = new MemoryScope(['OP1', 'OP2', 'OP3'], []);
    const jobs = new RecordingJobProducer();
    const handler = new RecomputeNeighboursHandler(store, jobs, testSettings());
    const report = await handler.handle(
      { everywhere: false, recompute: true, limit: 2, continueUntilDone: true },
      testContext(),
    );
    expect(store.neighbourQueries[0]).toMatchObject({
      algoVersion: SIMILAR_AWARDS_ALGO_VERSION,
      recompute: true,
      afterId: null,
      limit: 2,
    });
    expect(store.neighbourQueries[0]?.members).toContain('Uzbekistan');
    expect(queuedInputs(jobs, 'compute-neighbours')).toEqual([
      { noticeId: 'OP1' },
      { noticeId: 'OP2' },
    ]);
    expect(queuedInputs(jobs, 'recompute-neighbours')).toEqual([
      { everywhere: false, recompute: true, limit: 2, continueUntilDone: true, afterId: 'OP2' },
    ]);
    expect(neighboursReportSchema.parse(report)).toEqual({
      everywhere: false,
      recompute: true,
      queued: 2,
      continued: true,
    });
  });

  it('walks the whole mirror everywhere and stops on a short batch', async () => {
    const store = new MemoryScope(['OP1'], []);
    const jobs = new RecordingJobProducer();
    const handler = new RecomputeNeighboursHandler(store, jobs, testSettings());
    const report = await handler.handle(
      { everywhere: true, recompute: false, limit: 200, continueUntilDone: true },
      testContext(),
    );
    expect(store.neighbourQueries[0]?.members).toBeNull();
    expect(report).toMatchObject({ queued: 1, continued: false });
  });
});
