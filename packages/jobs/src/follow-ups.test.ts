import { describe, expect, it } from 'vitest';

import { dispatchNoticeFollowUps, type JobSink, type NoticeFollowUpPlan } from './follow-ups.js';
import type { EnqueuedJob } from './producer.js';
import type { QueueName } from './queues.js';
import type { JobName } from './types.js';

/** Records each call; a queue named in `failing` answers like an unreachable Redis. */
function recordingSink(failing: readonly QueueName[] = []) {
  const calls: { queue: QueueName; name: JobName; inputs: object[] }[] = [];
  const answer = (queue: QueueName, name: JobName): EnqueuedJob => ({
    id: `${name}:1`,
    queue,
    name,
    deduplicated: false,
  });
  const sink: JobSink = {
    enqueue(queue, name, input) {
      if (failing.includes(queue)) {
        return Promise.reject(new Error('redis down'));
      }
      calls.push({ queue, name, inputs: [input] });
      return Promise.resolve(answer(queue, name));
    },
    enqueueMany(queue, name, inputs) {
      if (failing.includes(queue)) {
        return Promise.reject(new Error('redis down'));
      }
      calls.push({ queue, name, inputs: [...inputs] });
      return Promise.resolve(inputs.map(() => answer(queue, name)));
    },
  };
  return { sink, calls };
}

const NOTHING: NoticeFollowUpPlan = {
  parseAwards: false,
  discoverLinks: false,
  instantDigest: false,
  indexNoticeIds: [],
  extractNoticeIds: [],
  classifyNoticeIds: [],
};

describe('dispatchNoticeFollowUps', () => {
  it('queues each planned step on its queue, and nothing unplanned', async () => {
    const { sink, calls } = recordingSink();
    const outcome = await dispatchNoticeFollowUps(
      {
        ...NOTHING,
        discoverLinks: true,
        instantDigest: true,
        extractNoticeIds: ['MAN-1'],
        classifyNoticeIds: ['MAN-1'],
      },
      sink,
      { layers: ['L1'], requestId: 'req-1', onFailure: () => undefined },
    );
    expect(outcome).toEqual({
      queued: ['discover-links', 'saved-search-digest', 'extract-notice', 'classify'],
      failed: [],
    });
    expect(calls.map((call) => `${call.queue}/${call.name}`)).toEqual([
      'harvest/discover-links',
      'notify/saved-search-digest',
      'extract/extract-notice',
      'enrich/classify',
    ]);
    expect(calls[2]?.inputs).toEqual([{ noticeId: 'MAN-1', layers: ['L1'], reason: 'new_notice' }]);
    expect(calls[3]?.inputs).toEqual([{ noticeIds: ['MAN-1'] }]);
  });

  it('reports a step it cannot queue and carries on with the rest', async () => {
    const { sink, calls } = recordingSink(['index']);
    const failures: string[] = [];
    const outcome = await dispatchNoticeFollowUps(
      { ...NOTHING, indexNoticeIds: ['MAN-1'], parseAwards: true },
      sink,
      { layers: ['L1'], onFailure: (step) => failures.push(step) },
    );
    expect(outcome).toEqual({ queued: ['parse-awards'], failed: ['index-notice'] });
    expect(failures).toEqual(['index-notice']);
    expect(calls.map((call) => call.name)).toEqual(['parse-awards']);
  });
});
