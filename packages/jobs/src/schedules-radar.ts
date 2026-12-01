import { JOB_DEFINITIONS } from './types.js';

/**
 * The tender radar's recurring work (docs/RADAR.md), spread into
 * `RECURRING_SCHEDULES`; apart only to keep schedules.ts readable.
 */
export const RADAR_SCHEDULES = [
  // After the night's mirror pulls and the 04:43 pipeline sync: every World Bank
  // project's radar, so peer baselines and dates ("days left") move daily.
  {
    id: 'radar-sweep',
    job: 'radar-sweep',
    payload: {},
    pattern: '17 5 * * *',
    feature: 'radar',
    paid: false,
    queue: JOB_DEFINITIONS['radar-sweep'].queue,
    tz: 'UTC',
  },
  // The Inspection Panel registers a few cases a year: weekly, Mondays.
  {
    id: 'refresh-panel-cases',
    job: 'refresh-panel-cases',
    payload: {},
    pattern: '37 3 * * 1',
    feature: 'radar',
    paid: false,
    queue: JOB_DEFINITIONS['refresh-panel-cases'].queue,
    tz: 'UTC',
  },
] as const;
