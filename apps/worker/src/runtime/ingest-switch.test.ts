import { describe, expect, it } from 'vitest';

import { TEST_FEATURES, testContext } from '../testing/fakes.js';
import type { BoundHandler, QueueProcessor } from './handler.js';
import { withIngestSwitch } from './ingest-switch.js';
import { planSchedules } from './schedule-policy.js';

const ran: string[] = [];
const handler =
  (name: string): BoundHandler =>
  () => {
    ran.push(name);
    return Promise.resolve({ ran: name });
  };

const ingest: QueueProcessor = {
  queue: 'ingest',
  handlers: new Map([
    ['sync-adb', handler('sync-adb')],
    ['refresh-source-logos', handler('refresh-source-logos')],
  ]),
};

const ids = (entries: readonly { readonly id: string }[]): string[] =>
  entries.map((entry) => entry.id).sort();

describe('the ingest switch', () => {
  it('leaves the processors alone while ingest is on', () => {
    expect(withIngestSwitch(ingest, TEST_FEATURES)).toBe(ingest);
  });

  it('skips only the aggregation jobs once ingest is off', async () => {
    const switched = withIngestSwitch(ingest, { ...TEST_FEATURES, ingest: false });
    ran.length = 0;
    await expect(
      switched.handlers.get('sync-adb')?.({ trigger: 'operator' }, testContext()),
    ).resolves.toEqual({
      skipped: 'ingest_disabled',
    });
    await expect(
      switched.handlers.get('refresh-source-logos')?.({}, testContext()),
    ).resolves.toEqual({
      ran: 'refresh-source-logos',
    });
    expect(ran).toEqual(['refresh-source-logos']);
  });

  it('removes every aggregation schedule, and keeps Pintell-owned ones', () => {
    const plan = planSchedules(['ingest', 'harvest', 'enrich'], {
      ...TEST_FEATURES,
      ingest: false,
    });
    expect(ids(plan.remove)).toEqual([
      'backfill-slice',
      'capture-ebrd-files',
      'discover-links',
      'enrich-team-leads',
      'enrich-websites',
      'parse-awards',
      'refresh-fx',
      'refresh-sanctions',
      'sync-adb',
      'sync-aiib',
      'sync-ebrd',
      'sync-projects',
      'sync-worldbank',
      'sync-worldbank-pipeline',
    ]);
    expect(ids(plan.upsert)).toEqual([
      'classify',
      'radar-sweep',
      'refresh-panel-cases',
      'refresh-source-logos',
    ]);
  });

  it('keeps the ECEPP file capture, which only links files to notices the mirror wrote', () => {
    const plan = planSchedules(['ingest'], {
      ...TEST_FEATURES,
      ingest: false,
      mirror: 'write',
      ebrdFiles: true,
    });
    expect(ids(plan.upsert)).toEqual(['capture-ebrd-files', 'refresh-source-logos']);
  });

  it('schedules the fallback pull whenever the mirror is on', () => {
    expect(ids(planSchedules(['mirror'], TEST_FEATURES).remove)).toEqual(['mirror-pull']);
    for (const mirror of ['shadow', 'write'] as const) {
      expect(ids(planSchedules(['mirror'], { ...TEST_FEATURES, mirror }).upsert)).toEqual([
        'mirror-pull',
      ]);
    }
  });
});
