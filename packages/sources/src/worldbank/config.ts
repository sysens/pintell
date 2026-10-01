import { z } from 'zod';

import { DEFAULT_USER_AGENT, RESPONSE_CAPS, resolveConfig } from '../shared/config.js';

const positiveInt = z.number().int().positive();

const worldBankConfigSchema = z.object({
  noticesUrl: z.url(),
  /** Public notice page; `{id}` is the notice id. */
  noticeDetailUrlTemplate: z.string().includes('{id}'),
  userAgent: z.string().min(1),
  timeoutMs: positiveInt,
  maxResponseBytes: positiveInt,
  /** Upstream accepts up to 500; 100 keeps one failed page cheap to retry. */
  rowsPerPage: positiveInt.max(500),
  /** Pages per unfiltered incremental run. */
  maxPages: positiveInt,
  /**
   * Pages per country when the periodic run is split by focus country. Small on
   * purpose: each country's feed is newest first, so two pages reach a
   * fortnight even for the busiest of them; older is the backfill's job.
   */
  focusPagesPerCountry: positiveInt,
  /**
   * The search engine behind procnotices rejects any `os` above 100 000
   * ("Value must be between 0 and 100000. Parameter name: $skip"), which is
   * why the archive is walked in partitions at all.
   */
  maxOffset: positiveInt,
  /** Pages per backfill slice, and the pause between them: the archive walk issues thousands of requests. */
  backfillPagesPerRun: positiveInt,
  backfillPageDelayMs: z.number().int().nonnegative(),
});
export type WorldBankConfig = z.infer<typeof worldBankConfigSchema>;

export const DEFAULT_WORLDBANK_CONFIG: WorldBankConfig = {
  noticesUrl: 'https://search.worldbank.org/api/v2/procnotices',
  noticeDetailUrlTemplate:
    'https://projects.worldbank.org/en/projects-operations/procurement-detail/{id}',
  userAgent: DEFAULT_USER_AGENT,
  timeoutMs: 30_000,
  maxResponseBytes: RESPONSE_CAPS.worldbankJson,
  rowsPerPage: 100,
  maxPages: 25,
  focusPagesPerCountry: 2,
  maxOffset: 100_000,
  backfillPagesPerRun: 40,
  backfillPageDelayMs: 250,
};

export function resolveWorldBankConfig(overrides: Partial<WorldBankConfig> = {}): WorldBankConfig {
  return resolveConfig(worldBankConfigSchema, DEFAULT_WORLDBANK_CONFIG, overrides);
}

const projectsConfigSchema = z.object({
  projectsUrl: z.url(),
  /**
   * The v3 projects API, asked when v2 has no record: v2 stopped gaining
   * projects around December 2024, and v3 lists sectors in their current taxonomy.
   */
  projectsV3Url: z.url(),
  documentsUrl: z.url(),
  userAgent: z.string().min(1),
  timeoutMs: positiveInt,
  maxResponseBytes: positiveInt,
  /** Documents requested per project; the WDS API pages at this size. */
  documentsRows: positiveInt.max(500),
  /** A healthy profile older than this is fetched again: projects gain documents for years. */
  refreshDays: positiveInt,
  /** Projects mirrored per cycle; each costs two requests. */
  batchSize: positiveInt,
  /** Backoff after a failed attempt: base × 2^(failures−1), capped at `retryMaxDays`. */
  retryBaseMinutes: positiveInt,
  retryMaxDays: positiveInt,
});
export type WorldBankProjectsConfig = z.infer<typeof projectsConfigSchema>;

export const DEFAULT_WORLDBANK_PROJECTS_CONFIG: WorldBankProjectsConfig = {
  projectsUrl: 'https://search.worldbank.org/api/v2/projects',
  projectsV3Url: 'https://search.worldbank.org/api/v3/projects',
  documentsUrl: 'https://search.worldbank.org/api/v3/wds',
  userAgent: DEFAULT_USER_AGENT,
  timeoutMs: 30_000,
  maxResponseBytes: RESPONSE_CAPS.worldbankJson,
  documentsRows: 100,
  refreshDays: 14,
  batchSize: 20,
  retryBaseMinutes: 60,
  retryMaxDays: 7,
};

export function resolveWorldBankProjectsConfig(
  overrides: Partial<WorldBankProjectsConfig> = {},
): WorldBankProjectsConfig {
  return resolveConfig(projectsConfigSchema, DEFAULT_WORLDBANK_PROJECTS_CONFIG, overrides);
}

const staffPageConfigSchema = z.object({
  /** Author directory of the Bank's blog: `{base}/{first initial}/{first-last}`. */
  baseUrl: z.url(),
  userAgent: z.string().min(1),
  timeoutMs: positiveInt,
  maxResponseBytes: positiveInt,
});
export type StaffPageConfig = z.infer<typeof staffPageConfigSchema>;

export const DEFAULT_STAFF_PAGE_CONFIG: StaffPageConfig = {
  baseUrl: 'https://blogs.worldbank.org/en/team',
  userAgent: DEFAULT_USER_AGENT,
  timeoutMs: 15_000,
  maxResponseBytes: RESPONSE_CAPS.htmlPage,
};

export function resolveStaffPageConfig(overrides: Partial<StaffPageConfig> = {}): StaffPageConfig {
  return resolveConfig(staffPageConfigSchema, DEFAULT_STAFF_PAGE_CONFIG, overrides);
}
