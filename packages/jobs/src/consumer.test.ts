import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';

import { JobPayloadError, parseJobPayload } from './consumer.js';
import { isJobName, JOB_NAMES, jobNamesOf } from './types.js';
import { QUEUE_NAMES } from './queues.js';
import { ENRICH_STEP_JOBS } from './triggers.js';

describe('parseJobPayload', () => {
  it('returns the normalised payload with defaults applied', () => {
    const payload = parseJobPayload('extract-notice', {
      noticeId: 'OP1',
      layers: ['L3', 'L1'],
      reason: 'operator',
    });
    expect(payload).toEqual({
      noticeId: 'OP1',
      layers: ['L1', 'L3'],
      force: false,
      reason: 'operator',
    });
  });

  it('fails without retries on malformed data, naming every issue', () => {
    let caught: Error | undefined;
    try {
      parseJobPayload('process-upload', { documentId: 'd1', organizationId: 7, noticeId: 7 });
    } catch (error) {
      caught = error instanceof Error ? error : undefined;
    }
    expect(caught).toBeInstanceOf(JobPayloadError);
    expect(caught).toBeInstanceOf(UnrecoverableError);
    const failure = caught instanceof JobPayloadError ? caught : undefined;
    expect(failure?.jobName).toBe('process-upload');
    expect(failure?.issues.some((issue) => issue.startsWith('organizationId:'))).toBe(true);
    expect(failure?.issues.some((issue) => issue.startsWith('noticeId:'))).toBe(true);
  });

  it('reports a non-object payload at the root', () => {
    expect(() => parseJobPayload('deadline-reminder', null)).toThrow(/\(root\)/);
  });
});

describe('job routing', () => {
  it('recognises job names', () => {
    expect(isJobName('sync-worldbank')).toBe(true);
    expect(isJobName('sync-everything')).toBe(false);
    expect(isJobName('toString')).toBe(false);
  });

  it('routes every job to exactly one queue and leaves no queue empty', () => {
    const routed = QUEUE_NAMES.flatMap((queue) => jobNamesOf(queue));
    expect([...routed].sort()).toEqual([...JOB_NAMES].sort());
    for (const queue of QUEUE_NAMES) {
      expect(jobNamesOf(queue).length).toBeGreaterThan(0);
    }
  });

  it('carries every job the architecture document lists', () => {
    const documented = {
      ingest: [
        'sync-worldbank',
        'sync-adb',
        'sync-ebrd',
        'backfill-slice',
        'sync-project',
        'refresh-fx',
        'refresh-sanctions',
      ],
      harvest: ['discover-links', 'fetch-document', 'process-upload'],
      extract: ['extract-notice', 'extract-upload', 'summarise-notice', 'judge-similarity'],
      index: ['index-notice', 'index-document', 'compute-neighbours'],
      enrich: [
        'classify',
        'parse-awards',
        'enrich-websites',
        'enrich-team-leads',
        'radar-project',
        'radar-sweep',
      ],
      notify: [
        'operator-new-organization',
        'saved-search-digest',
        'deadline-reminder',
        'profile-freshness',
      ],
      maintenance: [
        'prune-out-of-scope',
        'expire-answer-cache',
        'recompute-scores',
        'screen-organizations',
      ],
      mirror: ['mirror-pull', 'mirror-document-bytes'],
    } as const;
    for (const queue of QUEUE_NAMES) {
      expect(jobNamesOf(queue)).toEqual(expect.arrayContaining([...documented[queue]]));
    }
  });

  it('maps every operator enrichment step to an enrich job', () => {
    for (const job of Object.values(ENRICH_STEP_JOBS)) {
      expect(jobNamesOf('enrich')).toContain(job);
    }
  });
});
