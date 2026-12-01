import { RECURRING_SCHEDULES } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import { TEST_FEATURES } from '../testing/fakes.js';
import { isScheduleEnabled, planSchedules } from './schedule-policy.js';

const ids = (entries: readonly { readonly id: string }[]): string[] =>
  entries.map((entry) => entry.id).sort();

describe('planSchedules', () => {
  it('touches only the schedules of the queues this process consumes', () => {
    const plan = planSchedules(['notify'], TEST_FEATURES);
    expect(ids([...plan.upsert, ...plan.remove])).toEqual([
      'deadline-reminder',
      'profile-freshness',
      'saved-search-digest-daily',
      'saved-search-digest-weekly',
    ]);
  });

  it('does nothing at all when SCHEDULES_ENABLED is off (other replicas keep theirs)', () => {
    const plan = planSchedules(['ingest', 'enrich'], { ...TEST_FEATURES, schedules: false });
    expect(plan).toEqual({ upsert: [], remove: [] });
  });

  it('removes a source switched off by its own flag', () => {
    const plan = planSchedules(['ingest'], { ...TEST_FEATURES, adbSync: false });
    expect(ids(plan.remove)).toEqual(['capture-ebrd-files', 'sync-adb']);
    expect(ids(plan.upsert)).toEqual([
      'backfill-slice',
      'refresh-fx',
      'refresh-sanctions',
      'refresh-source-logos',
      'sync-aiib',
      'sync-ebrd',
      'sync-worldbank',
      'sync-worldbank-pipeline',
    ]);
  });

  it('keeps paid enrichment off until ENRICHMENT_AI_ENABLED is on', () => {
    const off = planSchedules(['enrich'], TEST_FEATURES);
    expect(ids(off.remove)).toEqual(['enrich-team-leads', 'enrich-websites']);
    expect(ids(off.upsert)).toEqual([
      'classify',
      'parse-awards',
      'radar-sweep',
      'refresh-panel-cases',
      'sync-projects',
    ]);
    const on = planSchedules(['enrich'], { ...TEST_FEATURES, enrichmentAi: true });
    expect(on.remove).toEqual([]);
  });

  it('keeps the AI pipeline sweeps off until their own flags are on', () => {
    const off = planSchedules(['extract', 'index'], TEST_FEATURES);
    expect(off.upsert).toEqual([]);
    expect(ids(off.remove)).toEqual(['extract-pending', 'index-pending', 'warm-vector-indexes']);
    const on = planSchedules(['extract', 'index'], {
      ...TEST_FEATURES,
      extraction: true,
      indexing: true,
    });
    expect(ids(on.upsert)).toEqual(['extract-pending', 'index-pending', 'warm-vector-indexes']);
  });

  it('gates backfill and harvest on their flags', () => {
    const plan = planSchedules(['ingest', 'harvest'], {
      ...TEST_FEATURES,
      backfill: false,
      harvest: false,
    });
    expect(ids(plan.remove)).toEqual(['backfill-slice', 'capture-ebrd-files', 'discover-links']);
  });

  it('captures ECEPP files only when EBRD_FILES_ENABLED and harvesting are both on', () => {
    const capture = (features: Partial<typeof TEST_FEATURES>): boolean =>
      ids(planSchedules(['ingest'], { ...TEST_FEATURES, ...features }).upsert).includes(
        'capture-ebrd-files',
      );
    expect(capture({})).toBe(false);
    expect(capture({ ebrdFiles: true })).toBe(true);
    expect(capture({ ebrdFiles: true, harvest: false })).toBe(false);
  });

  it('keeps quota housekeeping on whatever else is paused', () => {
    const allOff = {
      ...TEST_FEATURES,
      adbSync: false,
      ebrdSync: false,
      aiibSync: false,
      backfill: false,
      harvest: false,
      extraction: false,
      indexing: false,
      enrichmentAi: false,
    };
    const quota = RECURRING_SCHEDULES.filter((entry) => entry.feature === 'quota');
    expect(quota.map((entry) => entry.id)).toEqual(['reclaim-token-reservations']);
    for (const entry of quota) {
      expect(isScheduleEnabled(entry, allOff)).toBe(true);
    }
  });

  it('never enables a paid entry of an area that has no spending switch', () => {
    for (const entry of RECURRING_SCHEDULES) {
      const everything = {
        ...TEST_FEATURES,
        ebrdFiles: true,
        enrichmentAi: true,
        extraction: true,
        indexing: true,
        mirror: 'shadow' as const,
      };
      if (entry.paid) {
        expect(['enrichment', 'extraction', 'indexing']).toContain(entry.feature);
      }
      expect(isScheduleEnabled(entry, everything)).toBe(true);
    }
  });
});
