import { z } from 'zod';

import { DEFAULT_USER_AGENT, RESPONSE_CAPS, resolveConfig } from '../shared/config.js';

const positiveInt = z.number().int().positive();

const adbConfigSchema = z.object({
  /** The CSRN listing inside ADB's Consultant Management System; answers a guest session. */
  homeUrl: z.url(),
  /**
   * ADB's public tender search on www.adb.org, which `?searchstax[query]=<project number>`
   * narrows to that project's notices. Each of its CSRN entries links to the notice
   * itself, so it is the nearest a reader gets to the notice from a link we can build.
   */
  tendersUrl: z.url(),
  /**
   * Where a reader lands when a notice has no project page. A CSRN does have
   * a stable permalink (`OA.jsp?OAFunc=XXCRS_CSRN_PROFILE_PAGE&csrnKey=<64 hex>`,
   * keys from 2019 still open in a fresh guest session), but its key is
   * printed only on www.adb.org, behind a browser challenge; the CMS itself
   * never renders it. So this is the deepest link a guest client can build.
   */
  listingUrl: z.url(),
  userAgent: z.string().min(1),
  timeoutMs: positiveInt,
  maxResponseBytes: positiveInt,
  /** Cap for one attachment downloaded from a CSRN (ToR, RFP sections, templates). */
  maxFileBytes: positiveInt,
  /**
   * Budget for reading one file whole — a CSRN attachment or an IATI file.
   * The CMS serves files slowly: a 19 MB supervision ToR took almost six minutes.
   */
  fileTimeoutMs: positiveInt,
  /**
   * Quiet time between two CMS requests. Deliberately gentler than the World
   * Bank client: this is one Oracle E-Business Suite application server that
   * also serves ADB's own consultants, not a CDN-fronted search cluster.
   */
  requestGapMs: z.number().int().nonnegative(),
  /**
   * Listing pages per walk. The listing holds open notices only, 25 per page —
   * 193 rows over 8 pages when measured — so 20 leaves room for it to double
   * before a page is silently left unread.
   */
  maxPages: positiveInt,
  /**
   * How old a profile may get before it is re-read although its listing row
   * never moved: the bound on an edit the listing hash cannot see.
   */
  detailRefreshDays: positiveInt,
  /**
   * When the current CSRN reader shipped (its tabs, the attached files): a
   * profile read before it is re-read, a few per run; null when none is due.
   */
  detailReaderSince: z.date().nullable(),
  /** Stale profiles re-read in one run at most; the rest wait for the next tick. */
  maxRefreshesPerRun: positiveInt,
  /**
   * ADB's IATI activity file per recipient (`{code}`: `uz`, `kh`, `reg`) —
   * the one machine-readable project source www.adb.org serves without the
   * browser challenge that closes its project pages.
   */
  iatiUrlTemplate: z.string().includes('{code}'),
  /** Cap for one IATI file: the largest (India) is ~27 MB. */
  maxIatiBytes: positiveInt,
  /** How old a mirrored ADB project may get before IATI or its page is read again. */
  projectRefreshDays: positiveInt,
});
export type AdbConfig = z.infer<typeof adbConfigSchema>;

export const DEFAULT_ADB_CONFIG: AdbConfig = {
  homeUrl: 'https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE',
  tendersUrl: 'https://www.adb.org/projects/tenders',
  listingUrl: 'https://selfservice.adb.org/OA_HTML/adb/xxcrs/jsp/Csrn.jsp',
  userAgent: DEFAULT_USER_AGENT,
  timeoutMs: 40_000,
  maxResponseBytes: RESPONSE_CAPS.adbPage,
  maxFileBytes: RESPONSE_CAPS.document,
  fileTimeoutMs: 600_000,
  requestGapMs: 500,
  maxPages: 20,
  detailRefreshDays: 1,
  detailReaderSince: new Date('2026-09-25T18:00:00Z'),
  maxRefreshesPerRun: 20,
  iatiUrlTemplate: 'https://www.adb.org/iati/iati-activities-{code}.xml',
  maxIatiBytes: RESPONSE_CAPS.iatiFile,
  projectRefreshDays: 7,
};

export function resolveAdbConfig(overrides: Partial<AdbConfig> = {}): AdbConfig {
  return resolveConfig(adbConfigSchema, DEFAULT_ADB_CONFIG, overrides);
}

/** ADB states every deadline in Manila time, whatever the country of assignment. */
export const ADB_DEADLINE_ZONE = 'Asia/Manila';
