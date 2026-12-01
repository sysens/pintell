import { digestIds } from './digest-ids.js';
import { defineJob } from './job-definition.js';
import {
  radarNoticesPayload,
  radarProjectPayload,
  radarSweepPayload,
  refreshPanelCasesPayload,
} from './payloads/radar.js';

/**
 * The tender risk radar's jobs (docs/RADAR.md), on the `enrich` queue beside
 * award parsing whose output they read. A project's radar deduplicates on
 * its id, so a burst of mirrored notices of one project queues one run.
 */
export const RADAR_JOBS = {
  'radar-project': defineJob({
    queue: 'enrich',
    payload: radarProjectPayload,
    dedupe: (p) => [p.projectId, p.refresh ? 'refresh' : 'due'],
  }),
  'radar-notices': defineJob({
    queue: 'enrich',
    payload: radarNoticesPayload,
    dedupe: (p) => [digestIds(p.noticeIds)],
  }),
  'radar-sweep': defineJob({
    queue: 'enrich',
    payload: radarSweepPayload,
    dedupe: () => ['all'],
  }),
  'refresh-panel-cases': defineJob({
    queue: 'enrich',
    payload: refreshPanelCasesPayload,
    dedupe: () => ['all'],
  }),
};
