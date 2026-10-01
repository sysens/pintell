import { describe, expect, it } from 'vitest';

import { QUEUE_NAMES, QUEUE_POLICIES, queueOptions, workerOptions } from './queues.js';
import { schedulerArgs } from './scheduler-args.js';
import { RECURRING_SCHEDULES, SCHEDULE_FEATURES } from './schedules.js';
import { isJobName, JOB_DEFINITIONS } from './types.js';

const CRON_FIELD_RANGES = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
] as const;

/** Accepts `*`, `*\/n`, `a-b/n` and comma lists — the subset the schedules use. */
function isValidCronField(field: string, min: number, max: number): boolean {
  return field.split(',').every((item) => {
    const [range = '', step] = item.split('/');
    if (step !== undefined && !/^[1-9]\d*$/.test(step)) {
      return false;
    }
    if (range === '*') {
      return true;
    }
    const bounds = range.split('-').map(Number);
    return (
      bounds.length <= 2 &&
      bounds.every((value) => Number.isInteger(value) && value >= min && value <= max)
    );
  });
}

function minutesOf(pattern: string): number[] {
  const [minute = ''] = pattern.split(' ');
  if (minute.startsWith('*/')) {
    const step = Number(minute.slice(2));
    return Array.from({ length: 60 / step }, (_, index) => index * step);
  }
  return minute.split(',').map(Number);
}

describe('RECURRING_SCHEDULES', () => {
  it('targets existing jobs on their own queue with a valid payload', () => {
    for (const schedule of RECURRING_SCHEDULES) {
      expect(isJobName(schedule.job)).toBe(true);
      expect(QUEUE_NAMES).toContain(schedule.queue);
      expect(JOB_DEFINITIONS[schedule.job].queue).toBe(schedule.queue);
      expect(JOB_DEFINITIONS[schedule.job].payload.safeParse(schedule.payload).success).toBe(true);
      expect(SCHEDULE_FEATURES).toContain(schedule.feature);
    }
  });

  it('uses unique scheduler ids and five-field UTC cron patterns', () => {
    const ids = RECURRING_SCHEDULES.map((schedule) => schedule.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const schedule of RECURRING_SCHEDULES) {
      expect(schedule.tz).toBe('UTC');
      const fields = schedule.pattern.split(' ');
      expect(fields).toHaveLength(5);
      fields.forEach((field, index) => {
        const [min, max] = CRON_FIELD_RANGES[index] ?? [0, 0];
        expect(isValidCronField(field, min, max), `${schedule.id}: ${field}`).toBe(true);
      });
    }
  });

  it('keeps the agreed cadences', () => {
    const pattern = (id: string) => RECURRING_SCHEDULES.find((entry) => entry.id === id)?.pattern;
    expect(pattern('sync-worldbank')).toBe('0,5,10,15,20,25,30,35,40,45,50,55 * * * *');
    expect(pattern('sync-adb')).toBe('2,7,12,17,22,27,32,37,42,47,52,57 * * * *');
    expect(pattern('sync-ebrd')).toBe('4,9,14,19,24,29,34,39,44,49,54,59 * * * *');
    expect(pattern('sync-aiib')).toBe('1,6,11,16,21,26,31,36,41,46,51,56 * * * *');
    expect(pattern('backfill-slice')).toBe('*/5 * * * *');
    expect(pattern('discover-links')).toBe('*/10 * * * *');
    expect(pattern('extract-pending')).toBe('15,45 * * * *');
    expect(pattern('index-pending')).toBe('*/20 * * * *');
    expect(pattern('warm-vector-indexes')).toBe('*/5 * * * *');
    expect(minutesOf(pattern('classify') ?? '')).toHaveLength(4);
    expect(pattern('saved-search-digest-daily')).toBe('0 3 * * *');
    expect(pattern('saved-search-digest-weekly')).toBe('0 3 * * 1');
    expect(pattern('refresh-source-logos')).toBe('13 3 * * 1');
    expect(pattern('sync-worldbank-pipeline')).toBe('43 4 * * *');
    expect(pattern('expire-answer-cache')?.endsWith(' * * * *')).toBe(true);
  });

  it('never starts two upstream syncs in the same minute', () => {
    const syncMinutes = RECURRING_SCHEDULES.filter((entry) => entry.feature === 'sync').flatMap(
      (entry) => minutesOf(entry.pattern),
    );
    expect(new Set(syncMinutes).size).toBe(syncMinutes.length);
  });

  it('marks every token-spending schedule as paid', () => {
    const paid = RECURRING_SCHEDULES.filter((entry) => entry.paid).map((entry) => entry.job);
    expect(paid).toEqual(
      expect.arrayContaining([
        'extract-pending',
        'index-pending',
        'enrich-websites',
        'enrich-team-leads',
      ]),
    );
    expect(paid).not.toContain('sync-worldbank');
  });

  it('warms the vector indexes under the indexing switch without spending anything', () => {
    const entry = RECURRING_SCHEDULES.find((schedule) => schedule.id === 'warm-vector-indexes');
    expect(entry).toMatchObject({
      job: 'warm-vector-indexes',
      queue: 'index',
      feature: 'indexing',
      paid: false,
      payload: {},
    });
    expect(entry && schedulerArgs(entry).template.opts.attempts).toBe(1);
  });
});

describe('schedulerArgs', () => {
  it('builds upsertJobScheduler arguments with the parsed payload and retry policy', () => {
    const entry = RECURRING_SCHEDULES.find(
      (schedule) => schedule.id === 'saved-search-digest-weekly',
    );
    expect(entry).toBeDefined();
    if (entry === undefined) {
      return;
    }
    const args = schedulerArgs(entry);
    expect(args).toMatchObject({
      queue: 'notify',
      schedulerId: 'saved-search-digest-weekly',
      repeat: { pattern: '0 3 * * 1', tz: 'UTC' },
      template: { name: 'saved-search-digest', data: { frequency: 'weekly' } },
    });
    expect(args.template.opts).toMatchObject({
      attempts: QUEUE_POLICIES.notify.defaultJobOptions.attempts,
    });
    expect(args.template.opts).not.toHaveProperty('jobId');
  });

  it('applies job overrides to scheduled sweeps', () => {
    const entry = RECURRING_SCHEDULES.find((schedule) => schedule.id === 'backfill-slice');
    expect(entry && schedulerArgs(entry).template.opts.attempts).toBe(1);
  });
});

describe('queue options', () => {
  it('share one prefix between producers and workers', () => {
    for (const queue of QUEUE_NAMES) {
      expect(queueOptions(queue).prefix).toBe(workerOptions(queue).prefix);
      expect(workerOptions(queue).concurrency).toBeGreaterThan(0);
      expect(QUEUE_POLICIES[queue].defaultJobOptions.attempts).toBeGreaterThan(0);
    }
  });
});
