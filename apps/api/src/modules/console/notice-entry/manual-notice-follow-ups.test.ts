import { describe, expect, it } from 'vitest';

import type { LogSink } from '../../../common/logging/log-sink.js';
import { consoleSettings, FakeJobs, NOW } from '../testing/console-fakes.js';
import { ManualNoticeFollowUps, type ManualWrite } from './manual-notice-follow-ups.js';

const silent: LogSink = {
  error: () => undefined,
  warn: () => undefined,
  info: () => undefined,
  debug: () => undefined,
};

const write: ManualWrite = {
  notice: {
    id: 'MAN-7Q2K9D4XWE',
    noticeType: 'Request for Expression of Interest',
    deadlineAt: new Date('2026-10-15T12:00:00.000Z'),
    publishedOn: '2026-09-20',
    countries: ['Uzbekistan'],
    hasBody: true,
  },
  created: true,
  unclassified: true,
  fetchDocumentIds: ['doc-1'],
};

describe('ManualNoticeFollowUps', () => {
  it('queues what a sync write gets, plus classification and the operator’s links', async () => {
    const jobs = new FakeJobs();
    const followUps = new ManualNoticeFollowUps(
      jobs,
      consoleSettings({ indexingEnabled: true, extractionEnabled: true, modelAvailable: false }),
      silent,
    );
    const outcome = await followUps.dispatch(write, 'req-1', NOW);
    expect(outcome).toEqual({
      queued: [
        'discover-links',
        'saved-search-digest',
        'index-notice',
        'extract-notice',
        'classify',
        'fetch-document',
      ],
      failed: [],
    });
    expect(jobs.named('classify')).toEqual([{ noticeIds: ['MAN-7Q2K9D4XWE'] }]);
    expect(jobs.named('fetch-document')).toEqual([{ documentId: 'doc-1' }]);
    expect(jobs.named('extract-notice')).toEqual([
      { noticeId: 'MAN-7Q2K9D4XWE', layers: ['L1'], reason: 'new_notice' },
    ]);
  });

  it('plans no paid work while its switches are off, and no digest for an edit', async () => {
    const jobs = new FakeJobs();
    const followUps = new ManualNoticeFollowUps(jobs, consoleSettings(), silent);
    const outcome = await followUps.dispatch(
      { ...write, created: false, unclassified: false, fetchDocumentIds: [] },
      'req-1',
      NOW,
    );
    expect(outcome).toEqual({ queued: ['discover-links'], failed: [] });
  });

  it('reports a step the queue refused instead of failing the save', async () => {
    const jobs = new FakeJobs();
    const broken = {
      enqueue: jobs.enqueue,
      enqueueMany: () => Promise.reject(new Error('redis down')),
    };
    const followUps = new ManualNoticeFollowUps(broken, consoleSettings(), silent);
    const outcome = await followUps.dispatch(write, 'req-1', NOW);
    // The rule read of the new notice is planned too, and fails with the other batched steps.
    expect(outcome.failed).toEqual(['extract-notice', 'classify', 'fetch-document']);
    expect(outcome.queued).toEqual(['discover-links', 'saved-search-digest']);
  });
});
