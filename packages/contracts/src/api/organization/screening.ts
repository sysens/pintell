import { z } from 'zod';

import { screeningResultSchema } from '../../enums/compliance.js';
import { isoDateTimeSchema } from '../common.js';

/** A listed name one of the firm's own names came close to: for review, never a finding. */
export const screeningMatchSchema = z.object({
  entryId: z.string(),
  name: z.string(),
  matchedName: z.string(),
  score: z.number().min(0).max(1),
  source: z.string(),
  sanctionedBy: z.string().nullable(),
  nationality: z.string().nullable(),
  /** `YYYY-MM-DD`; null while the sanction is ongoing. */
  until: z.string().nullable(),
});
export type ScreeningMatchView = z.infer<typeof screeningMatchSchema>;

/**
 * `GET /v1/organization/screening` — the latest sanctions screening of the
 * organization's names (M3 §5), refreshed weekly and after a profile save.
 * Informational: the declaration stays the firm's own responsibility.
 */
export const sanctionsScreeningSchema = z.object({
  result: screeningResultSchema,
  matches: z.array(screeningMatchSchema).max(10),
  /** The lists read, with their publishers' names (attribution). */
  sources: z.array(z.string()),
  checkedAt: isoDateTimeSchema,
});
export type SanctionsScreening = z.infer<typeof sanctionsScreeningSchema>;

export const organizationScreeningSchema = z.object({
  screening: sanctionsScreeningSchema.nullable(),
});
export type OrganizationScreening = z.infer<typeof organizationScreeningSchema>;
