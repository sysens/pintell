import { DEFAULT_RETRY_POLICY, type RetryPolicy } from '@pintell/documents/fetch';
import {
  intervalPattern,
  isGridInterval,
  patternOffset,
  RECURRING_SCHEDULES,
  type ScheduleTuning,
} from '@pintell/jobs';
import type { AdbConfig } from '@pintell/sources/adb';
import type { AiibConfig } from '@pintell/sources/aiib';
import type { EbrdConfig } from '@pintell/sources/ebrd';
import type { WorldBankConfig, WorldBankProjectsConfig } from '@pintell/sources/worldbank';
import { envInt } from '@pintell/server-kit';
import { z } from 'zod';

const interval = envInt(1, 1440)
  .refine(isGridInterval, 'must divide an hour, or be whole hours dividing a day')
  .optional();
const count = (max: number) => envInt(1, max).optional();

/**
 * The operational knobs of the legacy settings (`*_INTERVAL_MINUTES`, batch
 * sizes, page caps, `HARVEST_MAX_BYTES`, the per-host delay). All optional:
 * unset means the shipped value, so nothing here restates a default that
 * lives in @pintell/jobs, @pintell/sources or @pintell/documents.
 */
export const tunableEnvSchema = z.object({
  SYNC_INTERVAL_MINUTES: interval,
  ADB_SYNC_INTERVAL_MINUTES: interval,
  EBRD_SYNC_INTERVAL_MINUTES: interval,
  AIIB_SYNC_INTERVAL_MINUTES: interval,
  BACKFILL_INTERVAL_MINUTES: interval,
  ENRICHMENT_INTERVAL_MINUTES: interval,
  HARVEST_INTERVAL_MINUTES: interval,
  EXTRACTION_INTERVAL_MINUTES: interval,
  INDEX_INTERVAL_MINUTES: interval,
  INDEX_WARM_INTERVAL_MINUTES: interval,
  /** The fallback pull of the IFI Aggregator's feed (webhooks trigger the rest); default 2. */
  MIRROR_INTERVAL_MINUTES: interval,

  CLASSIFY_BATCH_SIZE: count(500),
  PROJECT_SYNC_BATCH_SIZE: count(200),
  ENRICH_BATCH_SIZE: count(100),
  AWARD_PARSE_BATCH_SIZE: count(5000),
  HARVEST_DISCOVER_LIMIT: count(5000),
  HARVEST_BATCH_SIZE: count(1000),
  EXTRACTION_BATCH_SIZE: count(200),
  INDEX_BATCH_SIZE: count(2000),

  SYNC_ROWS_PER_PAGE: count(500),
  SYNC_MAX_PAGES: count(1000),
  SYNC_FOCUS_PAGES_PER_COUNTRY: count(100),
  BACKFILL_PAGES_PER_RUN: count(200),
  BACKFILL_PAGE_DELAY_MS: envInt(0, 60_000).optional(),
  ADB_MAX_PAGES: count(50),
  ADB_DETAIL_REFRESH_DAYS: count(365),
  EBRD_DETAIL_REFRESH_DAYS: count(365),
  PROJECT_REFRESH_DAYS: count(365),
  PROJECT_RETRY_BASE_MINUTES: count(10_080),
  PROJECT_RETRY_MAX_DAYS: count(365),

  HARVEST_MAX_BYTES: envInt(1024, 512 * 1024 * 1024).optional(),
  HARVEST_PER_HOST_DELAY_MS: envInt(0, 60_000).optional(),
  HARVEST_HTTP_TIMEOUT_MS: envInt(5000, 600_000).optional(),
  HARVEST_RETRY_BASE_MINUTES: count(10_080),
  HARVEST_RETRY_MAX_DAYS: count(365),
  /**
   * Mirror World Bank project documents (beyond the ESRS). Off: they are only
   * linked to the Bank's own site, which is all the project page shows.
   */
  HARVEST_PROJECT_DOCUMENTS: z
    .stringbool({ error: 'must be a boolean (true/false, 1/0, yes/no, on/off)' })
    .optional(),
  /** No new document is fetched while stored documents take more than this. */
  DOCUMENT_STORAGE_MAX_GB: envInt(1, 10_000).optional(),
});
export type TunableEnv = z.output<typeof tunableEnvSchema>;

/** Shipped values of the knobs no package owns. */
const DEFAULT_STORAGE_MAX_GB = 20;
const GIB = 1024 ** 3;

type IntervalVariable = {
  [Key in keyof TunableEnv]-?: Key extends `${string}_INTERVAL_MINUTES` ? Key : never;
}[keyof TunableEnv];

/** Which schedules each interval retimes; each keeps its minute offset. */
const INTERVALS: readonly (readonly [IntervalVariable, readonly string[]])[] = [
  ['SYNC_INTERVAL_MINUTES', ['sync-worldbank']],
  ['ADB_SYNC_INTERVAL_MINUTES', ['sync-adb']],
  ['EBRD_SYNC_INTERVAL_MINUTES', ['sync-ebrd']],
  ['AIIB_SYNC_INTERVAL_MINUTES', ['sync-aiib']],
  ['BACKFILL_INTERVAL_MINUTES', ['backfill-slice']],
  [
    'ENRICHMENT_INTERVAL_MINUTES',
    ['classify', 'sync-projects', 'parse-awards', 'enrich-websites', 'enrich-team-leads'],
  ],
  ['HARVEST_INTERVAL_MINUTES', ['discover-links']],
  ['EXTRACTION_INTERVAL_MINUTES', ['extract-pending']],
  ['INDEX_INTERVAL_MINUTES', ['index-pending']],
  ['INDEX_WARM_INTERVAL_MINUTES', ['warm-vector-indexes']],
  ['MIRROR_INTERVAL_MINUTES', ['mirror-pull']],
];

/** Which schedule payload field each batch size sets. */
type SizeVariable = {
  [Key in keyof TunableEnv]-?: Key extends `${string}_BATCH_SIZE` | 'HARVEST_DISCOVER_LIMIT'
    ? Key
    : never;
}[keyof TunableEnv];

const SIZES: readonly (readonly [SizeVariable, string, string])[] = [
  ['CLASSIFY_BATCH_SIZE', 'classify', 'limit'],
  ['PROJECT_SYNC_BATCH_SIZE', 'sync-projects', 'limit'],
  ['ENRICH_BATCH_SIZE', 'enrich-websites', 'limit'],
  ['ENRICH_BATCH_SIZE', 'enrich-team-leads', 'limit'],
  ['AWARD_PARSE_BATCH_SIZE', 'parse-awards', 'limit'],
  ['HARVEST_DISCOVER_LIMIT', 'discover-links', 'limit'],
  ['HARVEST_BATCH_SIZE', 'discover-links', 'fetchLimit'],
  ['EXTRACTION_BATCH_SIZE', 'extract-pending', 'limit'],
  ['INDEX_BATCH_SIZE', 'index-pending', 'limit'],
];

export interface HarvestTunables {
  readonly maxBytes: number | undefined;
  readonly perHostDelayMs: number | undefined;
  readonly timeoutMs: number | undefined;
  readonly retry: RetryPolicy;
  /** Queue project documents beyond the ESRS, for focus projects with a live notice. */
  readonly projectDocuments: boolean;
  /** Stored document bytes past which the harvest fetches nothing new. */
  readonly storageMaxBytes: number;
}

/** What the processors and the scheduler read; every field absent means "the shipped value". */
export interface WorkerTunables {
  /** Per scheduler id. */
  readonly schedules: ReadonlyMap<string, ScheduleTuning>;
  readonly worldBank: Partial<
    Pick<
      WorldBankConfig,
      | 'rowsPerPage'
      | 'maxPages'
      | 'focusPagesPerCountry'
      | 'backfillPagesPerRun'
      | 'backfillPageDelayMs'
    >
  >;
  readonly adb: Partial<Pick<AdbConfig, 'maxPages' | 'detailRefreshDays'>>;
  readonly ebrd: Partial<Pick<EbrdConfig, 'detailRefreshDays'>>;
  readonly aiib: Partial<Pick<AiibConfig, 'batchSize'>>;
  readonly projects: Partial<
    Pick<WorldBankProjectsConfig, 'refreshDays' | 'retryBaseMinutes' | 'retryMaxDays'>
  >;
  readonly harvest: HarvestTunables;
}

/** The set values only: the source configs validate a merged object, where `undefined` is an error. */
function present<Key extends string>(
  values: Readonly<Record<Key, number | undefined>>,
): Partial<Record<Key, number>> {
  const result: Partial<Record<Key, number>> = {};
  for (const [key, value] of Object.entries<number | undefined>(values)) {
    if (value !== undefined) {
      result[key as Key] = value;
    }
  }
  return result;
}

function scheduleTunings(env: TunableEnv): Map<string, ScheduleTuning> {
  const patterns = new Map<string, string>();
  for (const [variable, ids] of INTERVALS) {
    const minutes = env[variable];
    if (minutes === undefined) {
      continue;
    }
    for (const id of ids) {
      const entry = RECURRING_SCHEDULES.find((schedule) => schedule.id === id);
      if (entry !== undefined) {
        patterns.set(id, intervalPattern(minutes, patternOffset(entry.pattern)));
      }
    }
  }
  const sizes = new Map<string, Record<string, number>>();
  for (const [variable, id, field] of SIZES) {
    const size = env[variable];
    if (size !== undefined) {
      sizes.set(id, { ...sizes.get(id), [field]: size });
    }
  }
  const tunings = new Map<string, ScheduleTuning>();
  for (const id of new Set([...patterns.keys(), ...sizes.keys()])) {
    const pattern = patterns.get(id);
    const size = sizes.get(id);
    tunings.set(id, {
      ...(pattern === undefined ? {} : { pattern }),
      ...(size === undefined ? {} : { sizes: size }),
    });
  }
  return tunings;
}

export function workerTunables(env: TunableEnv): WorkerTunables {
  return {
    schedules: scheduleTunings(env),
    worldBank: present({
      rowsPerPage: env.SYNC_ROWS_PER_PAGE,
      maxPages: env.SYNC_MAX_PAGES,
      focusPagesPerCountry: env.SYNC_FOCUS_PAGES_PER_COUNTRY,
      backfillPagesPerRun: env.BACKFILL_PAGES_PER_RUN,
      backfillPageDelayMs: env.BACKFILL_PAGE_DELAY_MS,
    }),
    adb: present({ maxPages: env.ADB_MAX_PAGES, detailRefreshDays: env.ADB_DETAIL_REFRESH_DAYS }),
    ebrd: present({ detailRefreshDays: env.EBRD_DETAIL_REFRESH_DAYS }),
    aiib: {},
    projects: present({
      refreshDays: env.PROJECT_REFRESH_DAYS,
      retryBaseMinutes: env.PROJECT_RETRY_BASE_MINUTES,
      retryMaxDays: env.PROJECT_RETRY_MAX_DAYS,
    }),
    harvest: {
      maxBytes: env.HARVEST_MAX_BYTES,
      perHostDelayMs: env.HARVEST_PER_HOST_DELAY_MS,
      timeoutMs: env.HARVEST_HTTP_TIMEOUT_MS,
      retry: {
        baseMinutes: env.HARVEST_RETRY_BASE_MINUTES ?? DEFAULT_RETRY_POLICY.baseMinutes,
        maxDays: env.HARVEST_RETRY_MAX_DAYS ?? DEFAULT_RETRY_POLICY.maxDays,
      },
      projectDocuments: env.HARVEST_PROJECT_DOCUMENTS ?? false,
      storageMaxBytes: (env.DOCUMENT_STORAGE_MAX_GB ?? DEFAULT_STORAGE_MAX_GB) * GIB,
    },
  };
}
