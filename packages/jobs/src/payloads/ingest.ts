import { z } from 'zod';

import { batchLimit, entityIdSchema, jobPayload, syncTriggerSchema } from './common.js';

/**
 * World Bank notices sync. Without filters the worker walks the focus
 * countries one filtered request each (legacy L-01: a global read can push a
 * focus notice past the window before it is seen); `country`/`methodCode`
 * narrow an operator-triggered run.
 */
export const syncWorldbankPayload = jobPayload({
  trigger: syncTriggerSchema,
  /** Upstream pages to read; the worker's configured default when absent. */
  pages: z.number().int().min(1).max(1000).optional(),
  /** Upstream `project_ctry_name`, exactly as the World Bank spells it. */
  country: z.string().trim().min(2).max(100).optional(),
  /** Upstream procurement method code (e.g. `QCBS`). */
  methodCode: z.string().trim().min(1).max(20).optional(),
  /** Rows per upstream page; the configured size when absent (legacy `rows`). */
  rows: z.number().int().min(1).max(500).optional(),
});

/**
 * The World Bank's project pipeline (not yet approved) as potential
 * opportunities: one read of the projects API, daily.
 */
export const syncWorldbankPipelinePayload = jobPayload({
  trigger: syncTriggerSchema,
});

/**
 * Re-read every open profile page even when its listing row did not move: the
 * repair path after a change to how a profile is read (legacy
 * `sync_adb`/`sync_ebrd --refresh-profiles`).
 */
const refreshProfiles = z.boolean().default(false);

/** ADB consulting (CSRN) listing walk (L-03). */
export const syncAdbPayload = jobPayload({
  trigger: syncTriggerSchema,
  pages: z.number().int().min(1).max(50).optional(),
  refreshProfiles,
});

/** EBRD ECEPP listing read (L-04): the whole list is one request, so no paging knob. */
export const syncEbrdPayload = jobPayload({
  trigger: syncTriggerSchema,
  refreshProfiles,
});

/** AIIB's whole procurement register is one ETag-revalidated static file. */
export const syncAiibPayload = jobPayload({
  trigger: syncTriggerSchema,
});

/**
 * One bounded slice of the World Bank archive backfill (L-02). Without a
 * partition the worker leases the next pending one; with one (console "run")
 * it advances exactly that partition.
 */
export const backfillSlicePayload = jobPayload({
  partitionId: entityIdSchema.optional(),
  pages: z.number().int().min(1).max(200).optional(),
  /** Rows per page; checkpoints are row offsets, so a slice of any size resumes cleanly. */
  rows: z.number().int().min(1).max(500).optional(),
});

/** Mirror one upstream project on demand (read path, L-05). */
export const syncProjectPayload = jobPayload({
  /** Upstream project id (`P123456` at the World Bank). */
  projectId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{2,32}$/, 'Expected an upstream project id'),
});

/** Each bank's logo, read from its own site into storage (weekly, or when an operator asks). */
export const refreshSourceLogosPayload = jobPayload({});

/** ECB reference rates for one business day (R8); the latest published day when absent. */
export const refreshFxPayload = jobPayload({
  date: z.iso.date().optional(),
});

/**
 * Historical rates for the dates the radar converts award prices on
 * (docs/RADAR.md, "Data"): every day a World Bank award or its estimate is
 * priced in a currency other than the US dollar. An operator's one-off, run
 * as a chain of batches over those days in date order; `afterDate` resumes
 * one, and only rows `fx_rates` lacks are added.
 */
export const backfillFxPayload = jobPayload({
  /** Only days after this one (`YYYY-MM-DD`); the earliest first when absent. */
  afterDate: z.iso.date().optional(),
  /** Days per batch: each may cost one Central Bank request, a second apart. */
  limit: batchLimit(100, 1000),
  /** Queue the next batch from this one's last day until no day is left. */
  continueUntilDone: z.boolean().default(false),
});

/** Reload the published debarment lists (M3 §5); every organization is screened again after. */
export const refreshSanctionsPayload = jobPayload({});
