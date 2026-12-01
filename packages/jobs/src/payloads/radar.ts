import { z } from 'zod';

import { entityIdSchema, jobPayload } from './common.js';

/**
 * The tender risk radar (docs/RADAR.md) of one World Bank project: its ISRs
 * and cost estimates refreshed when due, then every notice's radars and the
 * project's own computed from what the database holds.
 */
export const radarProjectPayload = jobPayload({
  projectId: entityIdSchema,
  /** Re-read the ISRs and estimates even when they are fresh (an operator's repair). */
  refresh: z.boolean().default(false),
});

/** Radars of notices that name no project: only their own checks apply. */
export const radarNoticesPayload = jobPayload({
  noticeIds: z.array(entityIdSchema).min(1).max(500),
});

/** The daily pass: every World Bank project with a notice gets a `radar-project`. */
export const radarSweepPayload = jobPayload({});

/** The Inspection Panel's case register, weekly. */
export const refreshPanelCasesPayload = jobPayload({});
