import { z } from 'zod';

import { DEFAULT_USER_AGENT, RESPONSE_CAPS, resolveConfig } from '../shared/config.js';

const positiveInt = z.number().int().positive();

const ebrdConfigSchema = z.object({
  /** The whole notice list: one DataTables page (~4 MB) holding every notice in every state. */
  listUrl: z.url(),
  /** The public per-notice permalink; `{id}` is the ECEPP `displayNoticeId`. */
  noticeUrlTemplate: z.string().includes('{id}'),
  userAgent: z.string().min(1),
  /**
   * Short on purpose: when ECEPP's rate limiter blocks the caller it drops the
   * SYN rather than answering, so a long timeout only holds the worker while the
   * limiter tarpits us. A blocked run should give up in seconds.
   */
  timeoutMs: positiveInt,
  maxResponseBytes: positiveInt,
  /** A full second between requests keeps a steady sync well under the portal's limit. */
  requestGapMs: z.number().int().nonnegative(),
  /** How old a mirrored notice page may get before it is re-read although its row never moved. */
  detailRefreshDays: positiveInt,
  /** When the current notice reader shipped: a page read before it is re-read; null when none is due. */
  detailReaderSince: z.date().nullable(),
  /** Stale pages re-read in one run at most; the rest wait for the next tick. */
  maxRefreshesPerRun: positiveInt,
  /** Mapped notices per yielded batch, so a killed run keeps what it already read. */
  batchSize: positiveInt,
});
export type EbrdConfig = z.infer<typeof ebrdConfigSchema>;

export const DEFAULT_EBRD_CONFIG: EbrdConfig = {
  listUrl: 'https://ecepp.ebrd.com/delta/noticeSearchResults.html',
  noticeUrlTemplate: 'https://ecepp.ebrd.com/delta/viewNotice.html?displayNoticeId={id}',
  userAgent: DEFAULT_USER_AGENT,
  timeoutMs: 25_000,
  maxResponseBytes: RESPONSE_CAPS.ebrdListing,
  requestGapMs: 1000,
  detailRefreshDays: 1,
  detailReaderSince: null,
  maxRefreshesPerRun: 10,
  batchSize: 10,
};

export function resolveEbrdConfig(overrides: Partial<EbrdConfig> = {}): EbrdConfig {
  return resolveConfig(ebrdConfigSchema, DEFAULT_EBRD_CONFIG, overrides);
}

/** ECEPP states every closing time in "UK Time", whatever the country of the assignment. */
export const EBRD_DEADLINE_ZONE = 'Europe/London';

/**
 * Listing states that mean a notice is live. Everything else — `Closed`,
 * `Information Only` (general notices, addenda, awards) — is not an
 * opportunity a bidder can act on, and is left unmirrored.
 */
export const EBRD_OPEN_STATES: ReadonlySet<string> = new Set(['open', 'preliminary']);
