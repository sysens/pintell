import { intervalPattern } from './intervals.js';
import { JOB_DEFINITIONS, type JobInput, type JobName, type JobQueueOf } from './types.js';
import { RADAR_SCHEDULES } from './schedules-radar.js';

/**
 * Environment switch a schedule belongs to. The worker maps each feature to its
 * own env flag (the legacy `*_ENABLED` settings), so one area can be paused
 * without touching the others.
 */
export const SCHEDULE_FEATURES = [
  'sync',
  'backfill',
  'enrichment',
  'harvest',
  'extraction',
  'indexing',
  'fx',
  'alerts',
  'cache',
  'quota',
  'mirror',
  'radar',
] as const;
export type ScheduleFeature = (typeof SCHEDULE_FEATURES)[number];

interface ScheduleSpec<Name extends JobName> {
  /** BullMQ scheduler id; stable, because upserting under a new id leaves the old one running. */
  readonly id: string;
  readonly job: Name;
  readonly payload: JobInput<Name>;
  /** Five-field cron, evaluated in `tz`. Minute offsets keep sources off each other's grid. */
  readonly pattern: string;
  readonly feature: ScheduleFeature;
  /**
   * The job spends model tokens or metered search. Such schedules must be
   * enabled explicitly: switching on a paid path is a decision, never a side
   * effect of configuring an API key (legacy lesson, `AI_CLASSIFY_ENABLED`).
   */
  readonly paid: boolean;
}

export interface RecurringSchedule<Name extends JobName = JobName> extends ScheduleSpec<Name> {
  readonly queue: JobQueueOf<Name>;
  readonly tz: 'UTC';
}

export type AnyRecurringSchedule = { [Name in JobName]: RecurringSchedule<Name> }[JobName];

function schedule<Name extends JobName>(spec: ScheduleSpec<Name>): RecurringSchedule<Name> {
  return { ...spec, queue: JOB_DEFINITIONS[spec.job].queue, tz: 'UTC' };
}

/**
 * Recurring work. The bank syncs run every five minutes (the product owner's
 * cadence, 2026-09-25); the rest match the legacy Celery beat cadences
 * (`pintell-old/backend/config/settings.py`). Registered idempotently at worker
 * boot with `upsertJobScheduler`; which ones are enabled is the worker's call.
 */
export const RECURRING_SCHEDULES: readonly AnyRecurringSchedule[] = [
  // Each bank every five minutes: World Bank on :00/:05…, ADB two minutes
  // later, EBRD four and AIIB one, so no two upstream walks start together.
  // The ingest queue runs one job at a time, so a slow walk delays the next
  // rather than overlapping it.
  schedule({
    id: 'sync-worldbank',
    job: 'sync-worldbank',
    payload: { trigger: 'schedule' },
    pattern: intervalPattern(5, 0),
    feature: 'sync',
    paid: false,
  }),
  schedule({
    id: 'sync-adb',
    job: 'sync-adb',
    payload: { trigger: 'schedule' },
    pattern: intervalPattern(5, 2),
    feature: 'sync',
    paid: false,
  }),
  schedule({
    id: 'sync-ebrd',
    job: 'sync-ebrd',
    payload: { trigger: 'schedule' },
    pattern: intervalPattern(5, 4),
    feature: 'sync',
    paid: false,
  }),
  schedule({
    id: 'sync-aiib',
    job: 'sync-aiib',
    payload: { trigger: 'schedule' },
    pattern: intervalPattern(5, 1),
    feature: 'sync',
    paid: false,
  }),
  // A no-op once every partition is complete, so it can stay scheduled.
  schedule({
    id: 'backfill-slice',
    job: 'backfill-slice',
    payload: {},
    pattern: '*/5 * * * *',
    feature: 'backfill',
    paid: false,
  }),
  // The legacy 15-minute enrichment cycle, one job per step, staggered so the
  // single-slot enrich queue takes them in the legacy order.
  schedule({
    id: 'classify',
    job: 'classify',
    payload: {},
    pattern: '1,16,31,46 * * * *',
    feature: 'enrichment',
    paid: false,
  }),
  schedule({
    id: 'sync-projects',
    job: 'sync-projects',
    payload: {},
    pattern: '3,18,33,48 * * * *',
    feature: 'enrichment',
    paid: false,
  }),
  schedule({
    id: 'parse-awards',
    job: 'parse-awards',
    payload: {},
    pattern: '5,20,35,50 * * * *',
    feature: 'enrichment',
    paid: false,
  }),
  schedule({
    id: 'enrich-websites',
    job: 'enrich-websites',
    payload: {},
    pattern: '7,22,37,52 * * * *',
    feature: 'enrichment',
    paid: true,
  }),
  // Last on purpose: the weakest contact tier, the one worth losing when a
  // cycle runs long.
  schedule({
    id: 'enrich-team-leads',
    job: 'enrich-team-leads',
    payload: {},
    pattern: '9,24,39,54 * * * *',
    feature: 'enrichment',
    paid: true,
  }),
  // ECEPP section files of the open EBRD notices the mirror holds. Hourly: a
  // notice is read when it first appears and then once a day, so most ticks
  // find nothing due and never sign in (docs/ECEPP-OPPORTUNITY.md).
  schedule({
    id: 'capture-ebrd-files',
    job: 'capture-ebrd-files',
    payload: { trigger: 'schedule' },
    pattern: '26 * * * *',
    feature: 'harvest',
    paid: false,
  }),
  // Borrower-hosted documents vanish when a tender closes, hence the short cycle.
  schedule({
    id: 'discover-links',
    job: 'discover-links',
    payload: {},
    pattern: '*/10 * * * *',
    feature: 'harvest',
    paid: false,
  }),
  // A safety net: syncs queue extraction for new notices directly.
  schedule({
    id: 'extract-pending',
    job: 'extract-pending',
    payload: {},
    pattern: '15,45 * * * *',
    feature: 'extraction',
    paid: true,
  }),
  schedule({
    id: 'index-pending',
    job: 'index-pending',
    payload: {},
    pattern: '*/20 * * * *',
    feature: 'indexing',
    paid: true,
  }),
  // Keeps the HNSW pages resident (legacy warm_index, every five minutes):
  // 2.1 s cold versus 32 ms warm (D63). No embedding call, so not paid; it
  // follows the indexing switch because without an index there is nothing to warm.
  schedule({
    id: 'warm-vector-indexes',
    job: 'warm-vector-indexes',
    payload: {},
    pattern: '*/5 * * * *',
    feature: 'indexing',
    paid: false,
  }),
  // ECB reference rates appear around 16:00 CET; 16:30 UTC is after that in
  // both summer and winter time.
  schedule({
    id: 'refresh-fx',
    job: 'refresh-fx',
    payload: {},
    pattern: '30 16 * * *',
    feature: 'fx',
    paid: false,
  }),
  ...RADAR_SCHEDULES,
  // The banks update their debarment lists rarely: weekly, Sunday night.
  schedule({
    id: 'refresh-sanctions',
    job: 'refresh-sanctions',
    payload: {},
    pattern: '28 2 * * 0',
    feature: 'sync',
    paid: false,
  }),
  // The pipeline moves by weeks; daily at 04:43 UTC, a minute no sync starts in.
  schedule({
    id: 'sync-worldbank-pipeline',
    job: 'sync-worldbank-pipeline',
    payload: { trigger: 'schedule' },
    pattern: '43 4 * * *',
    feature: 'sync',
    paid: false,
  }),
  // A bank redesigns its site rarely; Mondays at 03:13 UTC, a minute no sync starts in.
  schedule({
    id: 'refresh-source-logos',
    job: 'refresh-source-logos',
    payload: {},
    pattern: '13 3 * * 1',
    feature: 'sync',
    paid: false,
  }),
  // 03:00 UTC is 08:00 in Tashkent: the digest is in the inbox at the start of the day.
  schedule({
    id: 'saved-search-digest-daily',
    job: 'saved-search-digest',
    payload: { frequency: 'daily' },
    pattern: '0 3 * * *',
    feature: 'alerts',
    paid: false,
  }),
  schedule({
    id: 'saved-search-digest-weekly',
    job: 'saved-search-digest',
    payload: { frequency: 'weekly' },
    pattern: '0 3 * * 1',
    feature: 'alerts',
    paid: false,
  }),
  schedule({
    id: 'deadline-reminder',
    job: 'deadline-reminder',
    payload: {},
    pattern: '30 3 * * *',
    feature: 'alerts',
    paid: false,
  }),
  // Weekly, Monday morning in Tashkent: registrations, certificates, turnover.
  schedule({
    id: 'profile-freshness',
    job: 'profile-freshness',
    payload: {},
    pattern: '40 3 * * 1',
    feature: 'alerts',
    paid: false,
  }),
  schedule({
    id: 'expire-answer-cache',
    job: 'expire-answer-cache',
    payload: {},
    pattern: '52 * * * *',
    feature: 'cache',
    paid: false,
  }),
  // The fallback pull of the IFI Aggregator's change feed (webhooks trigger the
  // rest); on whenever MIRROR_MODE is not off. MIRROR_INTERVAL_MINUTES retimes it.
  schedule({
    id: 'mirror-pull',
    job: 'mirror-pull',
    payload: { trigger: 'schedule' },
    pattern: intervalPattern(2, 1),
    feature: 'mirror',
    paid: false,
  }),
  // Always on: an orphaned reservation blocks an organization's allowance
  // until month end, whatever other features are paused.
  schedule({
    id: 'reclaim-token-reservations',
    job: 'reclaim-token-reservations',
    payload: {},
    pattern: '41 * * * *',
    feature: 'quota',
    paid: false,
  }),
];
